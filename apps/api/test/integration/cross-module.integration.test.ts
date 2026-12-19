import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "../../src/generated/prisma";

const enabled =
  process.env.RUN_CROSS_MODULE_INTEGRATION === "true" &&
  Boolean(process.env.API_BASE_URL) &&
  Boolean(process.env.DATABASE_URL);

test(
  "Phase 1–10 module routes are mounted and protected, with required roles and departments seeded",
  { skip: !enabled },
  async () => {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Cross-module integration tests must never run against production.");
    }

    const prisma = new PrismaClient();
    const baseUrl = process.env.API_BASE_URL!.replace(/\/$/, "");
    const api = (path: string) => baseUrl + "/api/v1" + path;

    try {
      await prisma.$connect();

      // A 401 confirms that a GET route is mounted behind authentication.
      // Keep each route unique so the check cannot pass by testing the same
      // controller endpoint twice while leaving another module untested.
      const protectedRoutes = [
        "/auth/me",
        "/applications",
        "/personnel",
        "/organization/units",
        "/organization/ranks",
        "/organization/positions",
        "/screening/candidate/exams",
        "/screening/interviews",
        "/academics/programs",
        "/cadets",
        "/cadets/batches",
        "/logistics/items",
        "/discipline/cases",
      ];

      for (const path of protectedRoutes) {
        const response = await fetch(api(path));
        assert.equal(
          response.status,
          401,
          `${path} must be mounted and reject unauthenticated requests (received ${response.status})`,
        );
      }

      const rolePermissions = await prisma.role.findMany({
        where: {
          key: {
            in: [
              "SUPER_ADMIN",
              "OCS_SUPERINTENDENT",
              "RECRUITMENT_OFFICER",
              "ADMISSION_OFFICER",
              "REGISTRAR",
              "TRAINING_OFFICER",
              "INSTRUCTOR",
              "ACADEMIC_OFFICER",
              "DISCIPLINARY_OFFICER",
              "LOGISTICS_OFFICER",
              "OFFICER_CANDIDATE",
            ],
          },
        },
        select: {
          key: true,
          permissions: { select: { permission: { select: { key: true } } } },
        },
      });

      const byRole = new Map(
        rolePermissions.map((role) => [
          role.key,
          new Set(role.permissions.map((entry) => entry.permission.key)),
        ]),
      );

      const required = [
        ["OCS_SUPERINTENDENT", "applications.review"],
        ["RECRUITMENT_OFFICER", "applications.review"],
        ["ADMISSION_OFFICER", "exams.manage"],
        ["REGISTRAR", "registration.manage"],
        ["TRAINING_OFFICER", "training.manage"],
        ["INSTRUCTOR", "grades.manage"],
        ["ACADEMIC_OFFICER", "grades.read"],
        ["DISCIPLINARY_OFFICER", "discipline.assign"],
        ["LOGISTICS_OFFICER", "logistics.manage"],
        ["OFFICER_CANDIDATE", "applications.submit"],
      ] as const;

      for (const [role, permission] of required) {
        assert.ok(byRole.has(role), `seeded role ${role} must exist`);
        assert.ok(
          byRole.get(role)!.has(permission),
          `role ${role} must have permission ${permission}`,
        );
      }

      const departments = await prisma.organizationUnit.findMany({
        where: { code: { in: ["ACADEMICS", "LOGISTICS", "ADMISSIONS", "DISCIPLINE"] } },
        select: { code: true },
      });
      assert.deepEqual(
        new Set(departments.map((department) => department.code)),
        new Set(["ACADEMICS", "LOGISTICS", "ADMISSIONS", "DISCIPLINE"]),
        "the four OCS departments must be seeded",
      );
    } finally {
      await prisma.$disconnect();
    }
  },
);
