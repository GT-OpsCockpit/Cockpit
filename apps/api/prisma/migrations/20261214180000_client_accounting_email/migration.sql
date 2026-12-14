-- Where the invoices go, apart from the account's main email
ALTER TABLE "Client" ADD COLUMN     "accountingEmail" TEXT;
