import Datastore from 'nedb-promises';
import path from 'path';
import { app } from 'electron';

// Store in userData directory for persistence
const dbPath = path.join(app.getPath('userData'), 'data');

// Database instances
export const database = {
  invoices: Datastore.create({
    filename: `${dbPath}/invoices.db`,
    autoload: true,
    timestampData: true
  }),

  stock: Datastore.create({
    filename: `${dbPath}/stock.db`,
    autoload: true,
    timestampData: true
  }),

  customers: Datastore.create({
    filename: `${dbPath}/customers.db`,
    autoload: true,
    timestampData: true
  }),

  customers_payments: Datastore.create({
    filename: `${dbPath}/customers_payments.db`,
    autoload: true,
    timestampData: true
  }),
  purchaserLedgers: Datastore.create({
    filename: `${dbPath}/purchaser_ledgers.db`,
    autoload: true,
    timestampData: true
  }),
  suppliers: Datastore.create({
    filename: `${dbPath}/suppliers.db`,
    autoload: true,
    timestampData: true
  }),
  invoice_reversals: Datastore.create({
    filename: `${dbPath}/invoice_reversals.db`,
    autoload: true,
    timestampData: true
  }),
   supplier_statments: Datastore.create({
    filename: `${dbPath}/supplier_statments.db`,
    autoload: true,
    timestampData: true
  }),
};