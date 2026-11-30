-- CreateTable
CREATE TABLE "ConfigTributaria" (
    "empresaId" TEXT NOT NULL,
    "regimen" TEXT,
    "tasaPpm" DOUBLE PRECISION,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConfigTributaria_pkey" PRIMARY KEY ("empresaId")
);
