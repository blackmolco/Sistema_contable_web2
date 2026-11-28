// Indices previsionales mensuales (UF/UTM/sueldo minimo/topes/tasa SIS) que
// Previred publica cada mes — son NACIONALES, no por empresa, asi que solo
// los carga el administrador global o un usuario que el autorice (una vez,
// sirven para todas las empresas). El resto solo puede leerlos, para poder
// mostrar "aun no se cargan los indices de este mes" en las liquidaciones.
const { Router } = require('express');
const { z } = require('zod');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { prisma, logger, auditLog } = require('../shared');
const { authenticateToken } = require('../middlewares/authenticate');
const { validate } = require('../middlewares/validate');
const { puedeCargarIndicadores } = require('../middlewares/permisos');
const { leerBoletinPrevired } = require('../services/indicadoresPrevired');

const router = Router();

const SIN_PERMISO = 'No tiene permiso para cargar los índices previsionales. Pídalo al administrador.';

async function exigirPermisoDeCarga(req, res, next) {
    try {
        if (await puedeCargarIndicadores(prisma, req.usuario)) return next();
        res.status(403).json({ error: SIN_PERMISO });
    } catch (err) {
        logger.error({ err }, 'Error revisando permiso de indicadores');
        res.status(500).json({ error: 'No se pudo revisar el permiso' });
    }
}

const leerPdfLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, message: { error: 'Demasiados archivos. Intente mas tarde.' } });
const subirPdf = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('archivo');

const indiceSchema = z.object({
    periodo: z.string().regex(/^\d{4}-\d{2}$/),
    valorUf: z.number().positive(),
    valorUtm: z.number().positive(),
    sueldoMinimo: z.number().positive(),
    topeAfpSaludUf: z.number().positive().default(90.0),
    topeCesantiaUf: z.number().positive().default(135.2),
    tasaSis: z.number().min(0).max(0.1),
    valorTramoA: z.number().min(0).default(0),
    valorTramoB: z.number().min(0).default(0),
    valorTramoC: z.number().min(0).default(0),
    // Sin valor por defecto: si no viene, se conserva el detalle guardado.
    detalle: z.record(z.any()).optional(),
});

router.get('/', authenticateToken, async (req, res) => {
    try {
        const { periodo } = req.query;
        if (periodo) {
            const indice = await prisma.indicePrevisional.findUnique({ where: { periodo: String(periodo) } });
            return res.json(indice || null);
        }
        const indices = await prisma.indicePrevisional.findMany({ orderBy: { periodo: 'desc' }, take: 24 });
        res.json(indices);
    } catch (err) {
        logger.error({ err }, 'Error obteniendo indices previsionales');
        res.status(500).json({ error: 'Error al obtener índices previsionales' });
    }
});

router.get('/permiso', authenticateToken, async (req, res) => {
    try {
        res.json({ puedeCargar: await puedeCargarIndicadores(prisma, req.usuario) });
    } catch (err) {
        logger.error({ err }, 'Error revisando permiso de indicadores');
        res.status(500).json({ error: 'No se pudo revisar el permiso' });
    }
});

// Lee un boletin de Previred (PDF) y devuelve los valores SIN guardarlos: quien
// los carga los revisa y despues los guarda con POST /.
router.post('/leer-pdf', authenticateToken, leerPdfLimiter, exigirPermisoDeCarga, (req, res) => {
    subirPdf(req, res, async (errorSubida) => {
        if (errorSubida) return res.status(400).json({ error: 'No se pudo recibir el archivo (máximo 5 MB, uno a la vez).' });
        try {
            if (!req.file || !req.file.buffer.subarray(0, 5).toString().startsWith('%PDF')) {
                return res.status(400).json({ error: 'Adjunta el boletín de Previred en formato PDF.' });
            }
            const leido = await leerBoletinPrevired(req.file.buffer);
            const actual = await prisma.indicePrevisional.findUnique({ where: { periodo: leido.periodo } });
            res.json({ ...leido, actual: actual || null });
        } catch (err) {
            if (err.status) return res.status(err.status).json({ error: err.message });
            logger.error({ err }, 'Error leyendo boletin de Previred');
            res.status(500).json({ error: 'Error al leer el PDF' });
        }
    });
});

router.post('/', authenticateToken, exigirPermisoDeCarga, validate(indiceSchema), async (req, res) => {
    try {
        const { periodo, ...data } = req.body;
        const indice = await prisma.indicePrevisional.upsert({
            where: { periodo },
            create: { periodo, ...data, actualizadoPor: req.usuario.email },
            update: { ...data, actualizadoPor: req.usuario.email },
        });
        await auditLog(req.usuario.id, 'ACTUALIZAR', 'IndicePrevisional', periodo, data, req.ip, req.headers['user-agent']);
        res.status(201).json(indice);
    } catch (err) {
        logger.error({ err }, 'Error guardando indices previsionales');
        res.status(500).json({ error: 'Error al guardar índices previsionales' });
    }
});

module.exports = router;
