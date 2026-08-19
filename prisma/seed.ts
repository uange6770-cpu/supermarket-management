import { PrismaClient, Role } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  });
  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

async function main() {
  console.log("Seeding database...");

  const password = await bcrypt.hash("admin123", 12);
  const managerPassword = await bcrypt.hash("manager123", 12);
  const cashierPassword = await bcrypt.hash("cashier123", 12);

  await prisma.user.upsert({
    where: { email: "admin@supermarket.com" },
    update: {},
    create: {
      name: "Admin User",
      email: "admin@supermarket.com",
      password: password,
      role: Role.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: "manager@supermarket.com" },
    update: {},
    create: {
      name: "Manager User",
      email: "manager@supermarket.com",
      password: managerPassword,
      role: Role.MANAGER,
    },
  });

  await prisma.user.upsert({
    where: { email: "cashier@supermarket.com" },
    update: {},
    create: {
      name: "Cashier User",
      email: "cashier@supermarket.com",
      password: cashierPassword,
      role: Role.CASHIER,
    },
  });

  console.log("Seed data created successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
