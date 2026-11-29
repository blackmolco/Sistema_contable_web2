-- Tesoreria e inventario dejan de guardarse solo en el navegador.
CREATE TABLE "TesoreriaSaldo" (
    "empresaId" TEXT NOT NULL,
    "saldoInicial" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TesoreriaSaldo_pkey" PRIMARY KEY ("empresaId")
);

CREATE TABLE "InventarioProducto" (
    "id" TEXT NOT NULL,
    "empresaId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL DEFAULT '',
    "categoria" TEXT NOT NULL,
    "unidad" TEXT NOT NULL DEFAULT 'UND',
    "precioCosto" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "precioVenta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stockActual" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stockMinimo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ubicacion" TEXT,
    "proveedor" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventarioProducto_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InventarioProducto_empresaId_codigo_key" ON "InventarioProducto"("empresaId", "codigo");
