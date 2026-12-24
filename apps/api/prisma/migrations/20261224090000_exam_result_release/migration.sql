-- Lets an exam keep results hidden until staff release them.
ALTER TABLE "entrance_exams" ADD COLUMN "holdResults" BOOLEAN NOT NULL DEFAULT false;
