
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const databaseService = {
  // Invoice operations
  createInvoice: async (data: any) => {
    
    try {
      const invoice = await prisma.invoice.create({ data });
      return invoice;
    } catch (error) {
      console.error('Error creating invoice:', error);
      return "error"
    }
  },
  getInvoices: async () => {
    return prisma.invoice.findMany();
  },
  getInvoiceByDates: async (startingDate :any , endingDate :any) => {
    return prisma.invoice.findMany({
      where: {
        date: {
          gte: startingDate,
          lte: endingDate,
        },
      },
    });
  },
  getInvoiceByCustomerID: async (customerID :any) => {
    return prisma.invoice.findMany({
      where: {
        customerID: customerID,
      },
    });
  },

  // stock operations
  createProduct: async (data: any) => {
    try {

      console.log("api hit");
      const product = await prisma.stock.create({ data });
      return product;
    } catch (error) {
      console.error('Error creating product:', error);
      return "error"
    }
  }
};

export type DatabaseService = typeof databaseService;