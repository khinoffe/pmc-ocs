import { PrismaClient } from "../../apps/api/src/generated/prisma";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const displayName = process.env.BOOTSTRAP_ADMIN_DISPLAY_NAME?.trim();

  if (!email || !password || !displayName) {
    throw new Error("Set BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD, and BOOTSTRAP_ADMIN_DISPLAY_NAME.");
  }
  if (password.length < 16) {
    throw new Error("Bootstrap password must contain at least 16 characters.");
  }

  const superAdminRole = await prisma.role.findUnique({ where: { key: "SUPER_ADMIN" } });
  if (!superAdminRole) throw new Error("Run the role seed before bootstrapping the administrator.");

  const existingSuperAdmin = await prisma.userRole.findFirst({
    where: { roleId: superAdminRole.id, user: { status: "ACTIVE" } },
  });
  if (existingSuperAdmin) {
    throw new Error("An active super administrator already exists. Bootstrap is one-time only.");
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) throw new Error("An account with this email already exists.");

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const user = await prisma.user.create({
    data: {
      email,
      displayName,
      passwordHash,
      status: "ACTIVE",
      roles: { create: { role: { connect: { id: superAdminRole.id } } } },
    },
  });

  await prisma.auditEvent.create({
    data: { actorId: user.id, action: "AUTH_BOOTSTRAP_SUPER_ADMIN", targetType: "User", targetId: user.id },
  });

  console.log("Initial super administrator created. Remove bootstrap credentials from the environment.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
