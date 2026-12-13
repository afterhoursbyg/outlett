-- Cashiers are now called billers. A plain rename keeps every existing membership.
ALTER TYPE "membership_role" RENAME VALUE 'CASHIER' TO 'BILLER';
