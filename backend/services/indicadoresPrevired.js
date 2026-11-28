// Lee el boletin mensual "Indicadores Previsionales PREVIRED" (PDF de una pagina)
// y extrae todos los indicadores que se usan para calcular remuneraciones.
//
// El texto de un PDF no viene en orden de lectura, y Previred cambia el diseño de
// vez en cuando (p. ej. desde agosto 2026 agrego "Rentabilidad Protegida"). Por eso
// se reconstruyen las FILAS VISUALES a partir de la posicion de cada trozo de texto
// (columnas separadas por " | ") y cada dato se busca por su etiqueta en su fila.
//
// Lo extraido NO se guarda solo: el usuario lo revisa antes (ver routes/indicesPrevisionales.js).

const MESES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const AFPS = ['capital', 'cuprum', 'habitat', 'planvital', 'provida', 'modelo', 'uno'];

/** Une los trozos de texto de una pagina en filas visuales. `items` = [{ str, x, y, ancho }]. */
function filasDesdeItems(items) {
    const orden = items.filter(i => i.str.trim() !== '').sort((a, b) => b.y - a.y || a.x - b.x);
    const filas = [];
    for (const item of orden) {
        const ultima = filas[filas.length - 1];
        if (ultima && Math.abs(ultima.y - item.y) <= 2.5) ultima.items.push(item);
        else filas.push({ y: item.y, items: [item] });
    }
    return filas.map(({ items: trozos }) => {
        trozos.sort((a, b) => a.x - b.x);
        let texto = '';
        let fin = null;
        for (const t of trozos) {
            if (fin !== null) {
                const hueco = t.x - fin;
                if (hueco > 14) texto += ' | ';
                else if (hueco > 1.2 && !texto.endsWith(' ') && !t.str.startsWith(' ')) texto += ' ';
            }
            texto += t.str;
            fin = t.x + t.ancho;
        }
        return texto.replace(/\s+/g, ' ').trim();
    }).join('\n');
}

async function leerFilasPdf(buffer) {
    // Ruta directa a la libreria: el index de pdf-parse 1.x ejecuta codigo de prueba en algunos entornos.
    const pdfParse = require('pdf-parse/lib/pdf-parse.js');
    const paginas = [];
    await pdfParse(buffer, {
        max: 2,
        pagerender: async (pagina) => {
            const contenido = await pagina.getTextContent();
            paginas.push(filasDesdeItems(contenido.items.map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], ancho: i.width }))));
            return '';
        },
    });
    return paginas.join('\n');
}

// "40.873,77" -> 40873.77; "$ 553.553" -> 553553; "1,62" -> 1.62
function numero(texto) {
    if (texto === undefined || texto === null) return null;
    const n = Number(String(texto).replace(/[$\s.]/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
}

// Etiqueta que tolera letras separadas ("Mayore s", "Part icu lar").
function montoTras(etiqueta) {
    const letras = etiqueta.split(' ').join('').split('').map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`${letras.join('\\s*')}\\s*:\\s*\\|?\\s*\\$\\s*([\\d.]+)`);
}

/** Extrae los indicadores del texto en filas (ver filasDesdeItems). Lanza error 422 si falta algo esencial. */
function parsearIndicadores(textoOriginal) {
    // Algunos boletines separan letras y signos: "(* *)", "( C )", "0, 90%".
    const texto = textoOriginal
        .replace(/\(([\s*]+)\)/g, (m) => `(${m.replace(/[^*]/g, '')})`)
        .replace(/\(\s*([A-D])\s*\)/g, '($1)')
        .replace(/(\d)\s*,\s*(\d)/g, '$1,$2');
    const error = (mensaje) => Object.assign(new Error(mensaje), { status: 422 });
    if (!/PREVIRED/i.test(texto)) throw error('El PDF no es un boletín de Indicadores Previsionales de Previred.');

    const mPeriodo = texto.match(/\(Remuneraciones\s+([A-Za-zÁÉÍÓÚáéíóú]+)\s+(\d{4})\)/);
    const mes = mPeriodo && MESES[mPeriodo[1].toLowerCase()];
    if (!mes) throw error('No se encontró "(Remuneraciones <mes> <año>)": no se puede saber a qué mes corresponde.');
    const periodo = `${mPeriodo[2]}-${String(mes).padStart(2, '0')}`;

    const uno = (regex, grupo = 1) => { const m = texto.match(regex); return m ? numero(m[grupo]) : null; };
    const varios = (regex) => { const m = texto.match(regex); return m ? m.slice(1).map(numero) : null; };

    // UF y UTM: la primera fila "Al <dia> de <mes>" es la del fin del periodo.
    const filasUf = [...texto.matchAll(/^Al \d{1,2} de [\p{L} ]+? del \d{4}\s*:\s*\|?\s*\$\s*([\d.]+,\d{2})(.*)$/gmu)];
    const valorUf = filasUf[0] ? numero(filasUf[0][1]) : null;
    const ufAnterior = filasUf[1] ? numero(filasUf[1][1]) : null;
    const montosUtm = filasUf[0] ? [...filasUf[0][2].matchAll(/\$\s*([\d.]+)/g)].map(m => numero(m[1])) : [];
    const [valorUtm = null, valorUta = null] = montosUtm;

    const afp = {};
    for (const nombre of AFPS) {
        const m = texto.match(new RegExp(`^${nombre}\\s*\\|?\\s*([\\d,]+)%\\s*\\|?\\s*([\\d,]+)%\\s*\\|?\\s*([\\d,]+)%`, 'im'));
        if (m) afp[nombre] = { trabajador: numero(m[1]), empleador: numero(m[2]), total: numero(m[3]) };
    }

    const sisPct = uno(/Tasa SIS\s*\|?\s*([\d,]+)\s*%/) ?? uno(/\(SIS\)\s*\(\*\)\s*\|?\s*([\d,]+)\s*%/) ?? uno(/\(SIS\)\s*:\s*([\d,]+)\s*%/);

    const topeAfp = varios(/afiliados a una AFP\s*\(([\d,]+) UF\)\s*:\s*\|?\s*\$\s*([\d.]+)/);
    const topeInp = varios(/afiliados al INP\s*\(([\d,]+) UF\)\s*:\s*\|?\s*\$\s*([\d.]+)/);
    const topeCesantia = varios(/Seguro de Cesant.a\s*\(([\d,]+) UF\)\s*:\s*\|?\s*\$\s*([\d.]+)/);

    const rentasMinimas = {
        dependientes: uno(montoTras('Trab. Dependientes e Independientes')),
        menoresMayores: uno(montoTras('Menores de 18 y Mayores de 65')),
        casaParticular: uno(montoTras('Trabajadores de Casa Particular')),
        noRemuneracional: uno(montoTras('Para fines no remuneracionales')),
    };

    const afcFila = (regex) => { const v = varios(regex); return v ? { empleador: v[0], trabajador: v[1] ?? 0 } : null; };
    const afc = {
        indefinido: afcFila(/^Plazo Indefinido\s*\|?\s*([\d,]+)% R\.I\.\s*\|?\s*([\d,]+)% R\.I\./m),
        plazoFijo: afcFila(/Plazo Fijo\s*\|?\s*([\d,]+)% R\.I\./),
        indefinido11: afcFila(/Plazo Indefinido 11 a.os o m.s\s*\(\*\)\s*\|?\s*([\d,]+)% R\.I\./),
        casaParticular: afcFila(/Trabajador de Casa Part[ a-z]*lar\s*\(\*\*\)\s*\|?\s*([\d,]+)% R\.I\./),
    };

    const pesado = (regex) => { const v = varios(regex); return v ? { total: v[0], empleador: v[1], trabajador: v[2] } : null; };

    const tramoA = varios(/1 \(A\)\s*\|?\s*\$\s*([\d.]+)\s*\|?\s*Renta <[^$\n]*\$\s*([\d.]+)/);
    const tramoB = varios(/2 \(B\)\s*\|?\s*\$\s*([\d.]+)\s*\|?\s*Renta >\s*\$\s*([\d.]+)\s*<\s*=\s*\$\s*([\d.]+)/);
    const tramoC = varios(/3 \(C\)\s*\|?\s*\$\s*([\d.]+)\s*\|?\s*Renta >\s*\$\s*([\d.]+)\s*<\s*=\s*\$\s*([\d.]+)/);
    const tramoD = uno(/4 \(D\)[^$\n]*Renta >\s*\$\s*([\d.]+)/);

    const faltan = Object.entries({
        'Valor UF': valorUf, 'Valor UTM': valorUtm, 'Sueldo mínimo': rentasMinimas.dependientes, 'Tasa SIS': sisPct,
        'Tope AFP/Salud': topeAfp, 'Tope Seguro de Cesantía': topeCesantia, 'Asignación familiar': tramoA && tramoB && tramoC,
        'Seguro de Cesantía (AFC)': afc.indefinido && afc.plazoFijo, 'Tabla de AFP': Object.keys(afp).length === AFPS.length || null,
    }).filter(([, v]) => !v).map(([nombre]) => nombre);
    if (faltan.length) throw error(`No se pudo leer: ${faltan.join(', ')}. Revisa el PDF o ingresa los datos a mano.`);

    // Un dato fuera de rango significa que se leyo mal: mejor avisar que calcular sueldos con el.
    const enRango = (valor, nombre, min, max) => { if (valor < min || valor > max) throw error(`El valor leído para ${nombre} (${valor}) está fuera de rango.`); };
    enRango(valorUf, 'la UF', 20000, 80000);
    enRango(valorUtm, 'la UTM', 40000, 120000);
    enRango(rentasMinimas.dependientes, 'el sueldo mínimo', 300000, 900000);
    enRango(sisPct, 'la tasa SIS (%)', 0, 5);
    for (const [nombre, t] of Object.entries(afp)) enRango(t.trabajador, `AFP ${nombre} (%)`, 10, 15);

    const avisos = [];
    if (Math.abs(topeAfp[1] / topeAfp[0] - valorUf) > 1) avisos.push('El tope AFP en pesos no coincide con la UF leída: revisa ambos valores.');

    return {
        periodo,
        valorUf,
        valorUtm,
        sueldoMinimo: rentasMinimas.dependientes,
        topeAfpSaludUf: topeAfp[0],
        topeCesantiaUf: topeCesantia[0],
        tasaSis: Math.round(sisPct * 100) / 10000,
        valorTramoA: tramoA[0],
        valorTramoB: tramoB[0],
        valorTramoC: tramoC[0],
        detalle: {
            ufAnterior,
            valorUta,
            topes: { afpSaludPesos: topeAfp[1], inpUf: topeInp?.[0] ?? null, inpPesos: topeInp?.[1] ?? null, cesantiaPesos: topeCesantia[1] },
            rentasMinimas,
            afp,
            seguroSocial: {
                rentabilidadProtegida: uno(/Rentabilidad Protegida\s*[:|]\s*([\d,]+)\s*%/) ?? 0,
                expectativaVida: uno(/Expectativa de Vida\s*[:|]\s*([\d,]+)\s*%/),
            },
            salud: { ccaf: uno(/CCAF\s*\|\s*([\d,]+)% R\.I\./), fonasa: uno(/FONASA\s*\|\s*([\d,]+)% R\.I\./) },
            afc,
            trabajoPesado: {
                pesado: pesado(/Trabajo Pesado\s*\|?\s*([\d,]+)%\s*\|?\s*([\d,]+)% R\.I\.\s*\|?\s*([\d,]+)% R\.I\./),
                menosPesado: pesado(/Trabajo Menos Pesado\s*\|?\s*([\d,]+)%\s*\|?\s*([\d,]+)% R\.I\.\s*\|?\s*([\d,]+)% R\.I\./),
            },
            apv: {
                topeMensualPesos: uno(/Tope Mensual \(50 UF\)\s*:\s*\|?\s*\$\s*([\d.]+)/),
                topeAnualPesos: uno(/Tope Anual \(600 UF\)\s*:\s*\|?\s*\$\s*([\d.]+)/),
                depositoConvenidoPesos: uno(/Tope Anual \(900 UF\)\s*:\s*\|?\s*\$\s*([\d.]+)/),
            },
            asignacionFamiliar: { rentaMaxA: tramoA[1], rentaMaxB: tramoB[2], rentaMaxC: tramoC[2], rentaDesdeD: tramoD },
        },
        avisos,
    };
}

async function leerBoletinPrevired(buffer) {
    let texto;
    try {
        texto = await leerFilasPdf(buffer);
    } catch {
        throw Object.assign(new Error('No se pudo abrir el PDF.'), { status: 422 });
    }
    return parsearIndicadores(texto);
}

module.exports = { leerBoletinPrevired, parsearIndicadores, filasDesdeItems, leerFilasPdf };
