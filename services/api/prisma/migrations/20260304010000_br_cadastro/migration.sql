-- Cadastro Brasil: CPF e endereço para professores e alunos

ALTER TABLE "teachers"
  ADD COLUMN "cpf" TEXT,
  ADD COLUMN "cep" TEXT,
  ADD COLUMN "address_street" TEXT,
  ADD COLUMN "address_number" TEXT,
  ADD COLUMN "address_complement" TEXT,
  ADD COLUMN "address_neighborhood" TEXT,
  ADD COLUMN "address_city" TEXT,
  ADD COLUMN "address_uf" CHAR(2);

-- Dados existentes (seed/dev): preenche CPF temporário único antes de NOT NULL
UPDATE "teachers" SET "cpf" = REPLACE("id"::text, '-', '') WHERE "cpf" IS NULL;
UPDATE "teachers" SET "phone_e164" = '+5511999999999' WHERE "phone_e164" IS NULL;

ALTER TABLE "teachers"
  ALTER COLUMN "cpf" SET NOT NULL,
  ALTER COLUMN "phone_e164" SET NOT NULL;

CREATE UNIQUE INDEX "teachers_cpf_key" ON "teachers"("cpf");

ALTER TABLE "students"
  ADD COLUMN "cpf" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "cep" TEXT,
  ADD COLUMN "address_street" TEXT,
  ADD COLUMN "address_number" TEXT,
  ADD COLUMN "address_complement" TEXT,
  ADD COLUMN "address_neighborhood" TEXT,
  ADD COLUMN "address_city" TEXT,
  ADD COLUMN "address_uf" CHAR(2),
  ADD COLUMN "guardian_cpf" TEXT;

UPDATE "students" SET "cpf" = REPLACE("id"::text, '-', '') WHERE "cpf" IS NULL;

ALTER TABLE "students"
  ALTER COLUMN "cpf" SET NOT NULL;

CREATE UNIQUE INDEX "students_cpf_key" ON "students"("cpf");
