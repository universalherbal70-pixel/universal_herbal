CREATE TABLE "JobWorkDispatch" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "processor" TEXT NOT NULL,
    "material" TEXT NOT NULL,
    "quantity" TEXT NOT NULL,
    "dispatchedOn" TEXT NOT NULL,
    "courier" TEXT,
    "tracking" TEXT,
    "receivedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    CONSTRAINT "JobWorkDispatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "JobWorkDispatch_number_key" ON "JobWorkDispatch"("number");
