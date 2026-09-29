// src/main/ipcHandlers.ts
import { BrowserWindow, ipcMain, Notification, dialog, app } from 'electron';
import { database } from './database/db';
import path from 'path';
import fs from 'fs-extra'
import exportToCSV from './helpers/utils'


export function setupIpcHandlers() {

  ipcMain.handle('hello', () => {
    return 'Hello from Electron!';
  });

  ipcMain.handle('show-notification', async (_, { title, body }) => {
    new Notification({ title, body }).show();
  });
  ipcMain.handle('confirm-dialog', async (_, { message }) => {
    const result = await dialog.showMessageBox({
      type: 'question',
      buttons: ['Cancel', 'Yes'],
      defaultId: 1,
      title: 'Confirm',
      message
    });
    return result.response === 1; // 1 = Yes
  });

  // for stock 
  ipcMain.handle('create-product', (_, data) => {
    // Persist the opening quantity separately; qty changes over time, while this
    // value is the immutable first Item Activity entry for the product.
    const product = {
      ...data,
      initialQty: data.initialQty ?? data.qty
    };
    console.log(product)
    return database.stock.insert(product);
  });
  ipcMain.handle('get-stock-products', () => {
    return database.stock.find({});
  });

  ipcMain.handle('deduct-quantity', async (_, data) => {
    for (const item of data) {
      const product = await database.stock.findOne({ _id: item._id })

      if (!product) {
        console.warn(`⚠️ Product not found for _id: ${item._id}`)
        continue
      }
      console.log(product);
      //@ts-ignore
      const newQty = product.qty - item.qty
      console.log(newQty)
      await database.stock.update(
        { _id: item._id },
        { $set: { qty: newQty, std: item.std } }
      )
    }

    return { success: true }
  })

  ipcMain.handle('delete-product', (_, id) => {
    console.log(id)
    return database.stock.remove({ _id: id }, {});
  });
  ipcMain.handle('edit-product', (_, data) => {
    console.log(data)
    return database.stock.update({ _id: data.id }, { $set: { qty: data.qty, std: data.std } });
  });

  ipcMain.handle('number-of-stock', () => {
    return database.stock.count({})
  })

  // Inventory-related handlers
  ipcMain.handle('update-stock', async (_, { productId, quantityChange }) => {
    try {
      const product = await database.stock.findOne({ _id: productId });
      if (!product) {
        throw new Error(`Product not found with ID: ${productId}`);
      }

      //@ts-ignore
      const newQty = product.qty + quantityChange;


      await database.stock.update(
        { _id: productId },
        { $set: { qty: newQty } }
      );

      return { success: true, newQuantity: newQty };
    } catch (error) {
      console.error('Error updating stock:', error);
      throw error;
    }
  });

  ipcMain.handle('get-product-by-id', async (_, { id }) => {
    try {
      const product = await database.stock.findOne({ _id: id });
      if (!product) {
        throw new Error(`Product not found with ID: ${id}`);
      }
      return product;
    } catch (error) {
      console.error('Error fetching product:', error);
      throw error;
    }
  });

  // Customer-related handlers
  ipcMain.handle('update-customer-balance', async (_, { customerId, amount }) => {
    try {
      const customer = await database.customers.findOne({ _id: customerId });
      if (!customer) {
        throw new Error(`Customer not found with ID: ${customerId}`);
      }

      //@ts-ignore
      const newBalance = customer.balance + amount;
      await database.customers.update(
        { _id: customerId },
        { $set: { balance: newBalance } }
      );

      return { success: true, newBalance };
    } catch (error) {
      console.error('Error updating customer balance:', error);
      throw error;
    }
  });

  ipcMain.handle('get-customer-by-id', async (_, { id }) => {
    try {
      const customer = await database.customers.findOne({ _id: id });
      if (!customer) {
        throw new Error(`Customer not found with ID: ${id}`);
      }
      return customer;
    } catch (error) {
      console.error('Error fetching customer:', error);
      throw error;
    }
  });

  // Invoice-related handlers

  ipcMain.handle('get-invoice-for-item', async (_, { itemId, dateRange, customerName, saleType }) => {
    try {
      // Build the query object
      const query = {
        'items._id': itemId  // Simplified query to find invoices containing the item
      };

      // Add date range filter if provided
      if (dateRange && (dateRange.start || dateRange.end)) {//@ts-ignore
        query.date = {};//@ts-ignore
        if (dateRange.start) query.date.$gte = new Date(dateRange.start);//@ts-ignore
        if (dateRange.end) query.date.$lte = new Date(dateRange.end);
      }

      // Add customer name filter if provided
      if (customerName) {
        //@ts-ignore
        query.customerName = new RegExp(customerName, 'i'); // Case-insensitive search
      }

      // Add sale type filter if provided
      if (saleType && saleType !== 'all') {
        //@ts-ignore
        query.saleType = saleType;
      }

      // Execute the query
      const invoices = await database.invoices.find(query).sort({ date: -1 }); // Newest first
      return invoices;
    } catch (error) {
      console.error('Error fetching invoices for item:', error);
      throw error;
    }
  });

  ipcMain.handle('update-invoice-complete', async (_, { originalInvoice, updatedInvoice, customerId, amountDifference }) => {
    // const session = await database.startSession(); // If your DB supports transactions
    // session.startTransaction();

    try {
      // 1. Restore original inventory quantities
      await Promise.all(originalInvoice.items.map(async (item) => {
        await database.stock.update(
          { _id: item._id },
          { $inc: { qty: item.qty } },
        );
      }));

      // 2. Subtract original amount from customer balance if loan
      if (originalInvoice.saleType === 'loan' && originalInvoice.customerId) {
        await database.customers.update(
          { _id: originalInvoice.customerId },
          { $inc: { balance: -originalInvoice.total } },
        );
      }

      // 3. Update inventory with new quantities
      await Promise.all(updatedInvoice.items.map(async (item) => {
        await database.stock.update(
          { _id: item._id },
          { $inc: { qty: -item.qty } },
        );
      }));

      // 4. Update customer balance if loan sale
      if (updatedInvoice.saleType === 'loan' && customerId) {
        await database.customers.update(
          { _id: customerId },
          { $inc: { balance: amountDifference } },
        );
      }

      // 5. Update the invoice record
      const updateResult = await database.invoices.update(
        { _id: updatedInvoice._id },
        { $set: updatedInvoice },
      );

      // await session.commitTransaction();
      return { success: true, updateResult };
    } catch (error) {
      // await session.abortTransaction();
      throw error;
    } finally {
      // session.endSession();
    }
  });
  ipcMain.handle('update-invoice', async (_, updatedSale) => {
    try {
      const result = await database.invoices.update(
        { _id: updatedSale._id },
        { $set: updatedSale }
      );
      return { success: true, result };
    } catch (error) {
      console.error('Error updating invoice:', error);
      throw error;
    }
  });

  ipcMain.handle('get-invoice-by-id', async (_, { id }) => {
    try {
      const invoice = await database.invoices.findOne({ _id: id });
      if (!invoice) {
        throw new Error(`Invoice not found with ID: ${id}`);
      }
      return invoice;
    } catch (error) {
      console.error('Error fetching invoice:', error);
      throw error;
    }
  });

  // for invoice 

  ipcMain.handle('get-next-invoice-number', async () => {
    try {
      // Get the highest numeric invoice number
      const lastInvoice = await database.invoices
        .findOne({})
        .sort({ invoiceNumber: -1 }); // Sort by number (descending)

      //@ts-ignore
      if (lastInvoice?.invoiceNumber) {
        //@ts-ignore
        return lastInvoice.invoiceNumber + 1; // Increment numerically
      }
      return 1; // Start from 1 if no invoices exist
    } catch (error) {
      console.error("Error generating invoice number:", error);
      return 1; // Fallback
    }
  });
  ipcMain.handle('create-invoice', (_, data) => {
    console.log(data)
    return database.invoices.insert(data);
  })
  // ipcMain.handle('create-full-invoice', async (_, payload) => {
  //   const { invoiceData, saleType, customerId, total, items } = payload;

  //   try {
  //     // 1. Insert invoice
  //     const invoiceWithLoanDetails = {
  //       ...invoiceData,
  //       amountPaid: 0,
  //       paymentStatus: 'unpaid',
  //       loanDetails: saleType === 'loan' ? {
  //         remainingAmount: total,
  //         paymentHistory: []
  //       } : null
  //     };

  //     await database.invoices.insert(invoiceWithLoanDetails);

  //     // 2. Update customer balance (if loan)
  //     if (saleType === 'loan' && customerId) {
  //       await database.customers.update({ _id: customerId }, { $inc: { balance: total } });
  //     }

  //     // 3. Deduct stock quantities
  //     for (const item of items) {
  //       await database.stock.update({ _id: item._id }, { $inc: { qty: -item.qty } });
  //     }

  //     return { success: true };
  //   } catch (err) {
  //     console.error('Atomic invoice creation failed:', err.message);
  //     throw new Error(err.message || 'Failed to create invoice');
  //   }
  // });

  ipcMain.handle('get-invoices', () => {
    return database.invoices.find({});
  })
  ipcMain.handle('delete-all-invoices', () => {
    return database.invoices.removeMany({}, {});
  })
  ipcMain.handle('delete-invoice', (_, id) => {
    return database.invoices.remove({ _id: id }, {});
  })
  ipcMain.handle('edit-invoice', async (_, updatedInvoice) => {
    try {
      const { _id, ...rest } = updatedInvoice;
      await database.invoices.update({ _id }, { $set: rest });
      return { success: true };
    } catch (err) {
      console.error('Invoice edit error:', err.message);
      return { success: false, message: err.message };
    }
  });
  // Add this new IPC handler
  ipcMain.handle('get-customer-loan-invoices', async (_, { customerId }) => {
    try {
      return await database.invoices.find({
        customerId,
        saleType: 'loan',
        paymentStatus: { $ne: 'paid' }
      });
    } catch (error) {
      console.error('Error fetching loan invoices:', error);
      return [];
    }
  });

  ipcMain.handle('customer_invoices', (_, data) => {
    console.log(data)
    //@ts-ignore
    return database.invoices.find({ customerId: data.id, customerName: data.name });
  })

  ipcMain.handle('by-date', (_, data) => {
    const startDate = data.startDate;
    const endDate = data.endDate;
    console.log(data)
    return database.invoices.find({ createdAt: { $gte: startDate, $lt: endDate } });
  })

  ipcMain.handle('number-of-today-sales', () => {
    const data = database.invoices.count({ createdAt: { $gte: new Date().setHours(0, 0, 0, 0) } });
    console.log(data);
    return data;
  })

  // for on loan customers

  ipcMain.handle('add-customer', async (_, data: any) => {
    try {
      // 1. Insert the customer
      const customer = await database.customers.insert(data);

      // 2. Create opening balance statement if balance is not zero
      if (data.balance !== 0) {
        const openingBalanceStatement = {
          type: 'opening_balance',
          customerId: customer._id,
          customerName: customer.name,
          date: new Date(),
          amount: data.balance,
          previousBalance: 0,
          newBalance: data.balance,
          notes: `Initial opening balance for new customer`,
          status: 'active',
          createdAt: new Date(),
          metadata: {
            customerCreationData: data
          }
        };

        await database.customers_payments.insert(openingBalanceStatement);
      }

      return customer;
    } catch (error) {
      console.error('Error adding customer:', error);
      throw new Error('Failed to add customer');
    }
  });

  ipcMain.handle('get-customers', () => {
    return database.customers.find({});
  })

  ipcMain.handle('add-customer-balance', async (_, data) => {
    console.log(data)
    const getCust = await database.customers.findOne({ _id: data.id });
    //@ts-ignore
    const newBalance = getCust.balance + data.balance;

    console.log({
      //@ts-ignore
      old_bal: getCust.balance,
      new_bal: newBalance
    });
    return database.customers.update({ _id: data.id }, { $set: { balance: newBalance } });
  })

  ipcMain.handle('get-customers-with-loans', async () => {
    try {
      return await database.customers.find({});
    } catch (error) {
      console.error('Error fetching customers with loans:', error);
      throw new Error('Failed to fetch customers with outstanding balances');
    }
  });
  // Customer Balance Handlers
  ipcMain.handle('adjust-customer-balance', async (_, { customerId, amount, operation = 'add' }) => {
    try {
      const customer = await database.customers.findOne({ _id: customerId });
      if (!customer) {
        throw new Error(`Customer not found with ID: ${customerId}`);
      }

      let newBalance;
      if (operation === 'add') {
        //@ts-ignore
        newBalance = customer.balance + amount;
      } else if (operation === 'subtract') {
        //@ts-ignore
        newBalance = customer.balance - amount;
        if (newBalance < 0) newBalance = 0; // Prevent negative balance
      } else {
        throw new Error('Invalid operation. Use "add" or "subtract"');
      }

      await database.customers.update(
        { _id: customerId },
        { $set: { balance: newBalance } }
      );

      return {
        success: true,
        //@ts-ignore
        previousBalance: customer.balance,
        newBalance,
        operation
      };
    } catch (error) {
      console.error('Error adjusting customer balance:', error);
      throw error;
    }
  });

  // Enhanced invoice update handler with proper stock and balance adjustments
  // ipcMain.handle('update-invoice-with-balance-stock', async (_, { newInvoice, originalInvoice }) => {
  //   try {
  //     // Validate inputs
  //     if (!newInvoice || !originalInvoice) {
  //       throw new Error('Missing invoice data');
  //     }

  //     // Check if invoice is fully paid
  //     if (originalInvoice.paymentStatus === 'paid' || originalInvoice.paymentStatus === 'partial' || (originalInvoice.amountPaid || 0) >= originalInvoice.total) {
  //       throw new Error('Cannot update a fully or partial paid invoice');
  //     }

  //     // Get customer and validate
  //     const customer = await database.customers.findOne({ _id: newInvoice.customerId });
  //     if (!customer) throw new Error(`Customer ${newInvoice.customerId} not found`);

  //     // Check for payments against this invoice
  //     const invoicePayments = await database.customers_payments.find({
  //       'appliedTo.invoiceNumber': originalInvoice.invoiceNumber,
  //       type: 'credit'
  //     });

  //     // Calculate total payments
  //     const totalPayments = invoicePayments.reduce((sum, payment) => { //@ts-ignore
  //       const applied = payment.appliedTo?.find(a => a.invoiceNumber === originalInvoice.invoiceNumber);
  //       return sum + (applied?.amount || 0);
  //     }, 0);

  //     // Validate the update won't create negative balance
  //     if (newInvoice.total < totalPayments) {
  //       throw new Error(
  //         `Cannot reduce invoice below paid amount (Rs. ${totalPayments.toLocaleString()}). ` +
  //         `Current total: Rs. ${originalInvoice.total.toLocaleString()}, ` +
  //         `Attempted new total: Rs. ${newInvoice.total.toLocaleString()}`
  //       );
  //     }

  //     // Calculate differences
  //     const balanceDifference = newInvoice.total - originalInvoice.total;
  //     const stockDifferences = newInvoice.items.map((item, i) => ({
  //       itemId: item._id,
  //       difference: item.qty - (originalInvoice.items[i]?.qty || 0)
  //     }));

  //     // Prepare updated invoice
  //     const updatedInvoice = {
  //       ...newInvoice,
  //       originalTotal: originalInvoice.originalTotal || originalInvoice.total,
  //       amountPaid: totalPayments,
  //       paymentStatus: totalPayments >= newInvoice.total ? 'paid' :
  //         totalPayments > 0 ? 'partial' : 'unpaid',
  //       status: 'edited',
  //       history: [
  //         ...(originalInvoice.history || []),
  //         {
  //           date: new Date(),
  //           changes: {
  //             total: { from: originalInvoice.total, to: newInvoice.total },
  //             items: newInvoice.items.map((item, i) => ({
  //               itemId: item._id,
  //               qty: { from: originalInvoice.items[i]?.qty, to: item.qty },
  //               price: { from: originalInvoice.items[i]?.price, to: item.price }
  //             }))
  //           },
  //           updatedBy: 'system'
  //         }
  //       ]
  //     };

  //     // Update stock quantities
  //     for (const { itemId, difference } of stockDifferences) {
  //       await database.stock.updateOne(
  //         { _id: itemId },
  //         { $inc: { qty: -difference } }
  //       );
  //     }

  //     // Handle financial adjustments for loan invoices
  //     if (newInvoice.saleType === 'loan' && balanceDifference !== 0) {
  //       // Create adjustment record
  //       const adjustmentRecord = {
  //         customerId: newInvoice.customerId,//@ts-ignore
  //         customerName: customer.name,
  //         receiptNumber: `ADJ-${newInvoice.invoiceNumber}`,
  //         amount: Math.abs(balanceDifference),
  //         date: new Date(),
  //         type: balanceDifference > 0 ? 'invoice_adjustment' : 'payment',
  //         notes: `Adjusted from Rs. ${originalInvoice.total.toLocaleString()} to Rs. ${newInvoice.total.toLocaleString()}`,//@ts-ignore
  //         previousBalance: customer.balance,//@ts-ignore
  //         newBalance: customer.balance + balanceDifference,
  //         invoiceNumber: newInvoice.invoiceNumber,
  //         affectsInvoice: newInvoice.invoiceNumber,
  //         createdAt: new Date()
  //       };

  //       await database.customers_payments.insert(adjustmentRecord);

  //       // Update customer balance
  //       //@ts-ignore
  //       const newBalance = Math.max(customer.balance + balanceDifference, 0);
  //       await database.customers.updateOne(
  //         { _id: newInvoice.customerId },
  //         { $set: { balance: newBalance } }
  //       );
  //     }

  //     // Final invoice update
  //     await database.invoices.updateOne(
  //       { _id: originalInvoice._id },
  //       { $set: updatedInvoice }
  //     );

  //     return {
  //       success: true,//@ts-ignore
  //       newBalance: customer.balance + balanceDifference,
  //       message: 'Invoice updated successfully'
  //     };

  //   } catch (error) {
  //     console.error('Invoice update error:', error);
  //     return {
  //       success: false,
  //       message: error.message || 'Failed to update invoice'
  //     };
  //   }
  // });

  // ipcMain.handle('reverse-sale', async (_, sale) => {
  //   try {
  //     // Validate input
  //     if (!sale || !sale._id) {
  //       throw new Error('Invalid sale data');
  //     }

  //     // Check if invoice is fully paid
  //     if (sale.paymentStatus === 'paid' || sale.paymentStatus === 'partial' || (sale.amountPaid || 0) >= sale.total) {
  //       throw new Error('Cannot reverse a fully or partial paid invoice');
  //     }

  //     // Check for payments against this invoice
  //     const invoicePayments = await database.customers_payments.find({
  //       'appliedTo.invoiceNumber': sale.invoiceNumber,
  //       type: 'credit'
  //     });

  //     // Calculate total payments
  //     const totalPayments = invoicePayments.reduce((sum, payment) => { //@ts-ignore
  //       const applied = payment.appliedTo?.find(a => a.invoiceNumber === sale.invoiceNumber);
  //       return sum + (applied?.amount || 0);
  //     }, 0);

  //     // Prevent reversal if payments exist
  //     if (totalPayments > 0) {
  //       throw new Error(
  //         `Cannot reverse invoice #${sale.invoiceNumber} because ` +
  //         `Rs. ${totalPayments.toLocaleString()} has already been paid. ` +
  //         `Please refund payments first.`
  //       );
  //     }

  //     // Mark as reversed
  //     await database.invoices.updateOne(
  //       { _id: sale._id },
  //       {
  //         $set: {
  //           status: 'reversed',
  //           reversedAt: new Date(),
  //           reversalReason: 'Manual reversal'
  //         }
  //       }
  //     );

  //     // Restore stock quantities
  //     for (const item of sale.items) {
  //       await database.stock.updateOne(
  //         { _id: item._id },
  //         { $inc: { qty: item.qty } }
  //       );
  //     }

  //     // Adjust customer balance if loan
  //     if (sale.customerId && sale.saleType === 'loan') {
  //       await database.customers.updateOne(
  //         { _id: sale.customerId },
  //         { $inc: { balance: -sale.total } }
  //       );
  //     }

  //     // Create audit record
  //     const reversalRecord = {
  //       type: 'reversal',
  //       invoiceNumber: sale.invoiceNumber,
  //       originalAmount: sale.total,
  //       date: new Date(),
  //       customerId: sale.customerId,
  //       customerName: sale.customerName,
  //       notes: `Reversal of invoice #${sale.invoiceNumber}`,
  //       createdAt: new Date()
  //     };

  //     await database.invoice_reversals.insert(reversalRecord);

  //     return {
  //       success: true,
  //       message: 'Invoice reversed successfully'
  //     };

  //   } catch (error) {
  //     console.error('Reversal error:', error);
  //     return {
  //       success: false,
  //       message: error.message || 'Failed to reverse sale'
  //     };
  //   }
  // });
  //@ts-ignore
  // ipcMain.handle('record-customer-payment', async (_, data) => {
  //   try {
  //     // 1. Validate input
  //     if (!data.customerId || !data.customerName || typeof data.amount !== 'number' || data.amount <= 0) {
  //       throw new Error('Invalid payment data');
  //     }

  //     // 2. Get customer
  //     const customer = await database.customers.findOne({ _id: data.customerId });
  //     if (!customer) throw new Error('Customer not found');

  //     // 3. Validate invoice if specified
  //     if (data.invoiceNumber) {
  //       const invoice = await database.invoices.findOne({
  //         invoiceNumber: data.invoiceNumber,
  //         status: { $ne: 'reversed' }
  //       });

  //       if (!invoice) {
  //         throw new Error(`Invoice #${data.invoiceNumber} not found or already reversed`);
  //       }

  //       // Check if payment would exceed invoice amount
  //       const existingPayments = await database.customers_payments.find({
  //         'appliedTo.invoiceNumber': data.invoiceNumber,
  //         type: 'credit'
  //       });

  //       const paidAmount = existingPayments.reduce((sum, payment) => { //@ts-ignore
  //         const applied = payment.appliedTo?.find(a => a.invoiceNumber === data.invoiceNumber);
  //         return sum + (applied?.amount || 0);
  //       }, 0);

  //       //@ts-ignore
  //       if (paidAmount + data.amount > invoice.total) {
  //         throw new Error(
  //           `Payment would exceed invoice amount\n` + //@ts-ignore
  //           `Invoice total: Rs. ${invoice.total.toLocaleString()}\n` +
  //           `Already paid: Rs. ${paidAmount.toLocaleString()}\n` +
  //           `Attempted payment: Rs. ${data.amount.toLocaleString()}`
  //         );
  //       }
  //     }

  //     // 4. Validate balance won't go negative
  //     //@ts-ignore
  //     const newBalance = customer.balance - data.amount;
  //     if (newBalance < 0) {
  //       throw new Error(
  //         `Payment would create negative balance\n` +//@ts-ignore
  //         `Current balance: Rs. ${customer.balance.toLocaleString()}\n` +
  //         `Payment amount: Rs. ${data.amount.toLocaleString()}`
  //       );
  //     }

  //     // 5. Create payment record
  //     const paymentRecord = {
  //       customerId: data.customerId,
  //       customerName: data.customerName,
  //       receiptNumber: data.receiptNumber || `PAY-${Date.now()}`,
  //       amount: data.amount,
  //       date: data.date ? new Date(data.date) : new Date(),
  //       type: 'credit',
  //       paymentMethod: data.paymentMethod || 'cash',
  //       notes: data.notes || '',//@ts-ignore
  //       previousBalance: customer.balance,
  //       newBalance: newBalance,
  //       invoiceNumber: data.invoiceNumber || null,
  //       appliedTo: data.invoiceNumber ? [{
  //         invoiceNumber: data.invoiceNumber,
  //         amount: data.amount
  //       }] : [],
  //       createdAt: data.createdAt
  //     };

  //     // 6. Save payment and update balance
  //     await database.customers_payments.insert(paymentRecord);
  //     await database.customers.updateOne(
  //       { _id: data.customerId },
  //       { $set: { balance: newBalance } }
  //     );

  //     // 7. Update invoice paid amount if applicable
  //     if (data.invoiceNumber) {
  //       await database.invoices.updateOne(
  //         { invoiceNumber: data.invoiceNumber },
  //         { $inc: { amountPaid: data.amount } }
  //       );
  //     }

  //     return {
  //       success: true,
  //       newBalance,
  //       receiptNumber: paymentRecord.receiptNumber,
  //       message: 'Payment recorded successfully'
  //     };
  //   } catch (error) {
  //     console.error('Payment error:', error);
  //     return {
  //       success: false,
  //       message: error.message || 'Failed to record payment'
  //     };
  //   }
  // });

  //   ipcMain.handle('record-customer-payment', async (_, data) => {
  //     try {
  //       // 1. Validate input
  //       if (!data.customerId || !data.customerName || typeof data.amount !== 'number' || data.amount <= 0) {
  //         throw new Error('Invalid payment data');
  //       }

  //       // 2. Get customer
  //       const customer = await database.customers.findOne({ _id: data.customerId });
  //       if (!customer) throw new Error('Customer not found');

  //       // 3. Validate balance won't go negative
  //       //@ts-ignore  
  //       const newBalance = customer.balance - data.amount;
  //       if (newBalance < 0) {
  //         throw new Error(
  //           `Payment would create negative balance\n` + //@ts-ignore  
  //           `Current balance: Rs. ${customer.balance.toLocaleString()}\n` +
  //           `Payment amount: Rs. ${data.amount.toLocaleString()}`
  //         );
  //       }

  //       let invoiceToUpdate = null;
  //       let appliedTo = [];

  //       // 4. Handle invoice-specific payment if applicable
  //       if (data.applyToInvoice && data.invoiceNumber) {
  //         invoiceToUpdate = await database.invoices.findOne({
  //           invoiceNumber: data.invoiceNumber,
  //           customerId: data.customerId
  //         });

  //         if (!invoiceToUpdate) {
  //           throw new Error(`Invoice #${data.invoiceNumber} not found for this customer`);
  //         }

  //         const remainingAmount = invoiceToUpdate.total - invoiceToUpdate.amountPaid;
  //         if (data.amount > remainingAmount) {
  //           throw new Error(
  //             `Payment exceeds remaining invoice amount\n` +
  //             `Invoice total: Rs. ${invoiceToUpdate.total.toLocaleString()}\n` +
  //             `Already paid: Rs. ${invoiceToUpdate.amountPaid.toLocaleString()}\n` +
  //             `Remaining: Rs. ${remainingAmount.toLocaleString()}\n` +
  //             `Attempted payment: Rs. ${data.amount.toLocaleString()}`
  //           );
  //         }

  //         appliedTo = [{
  //           invoiceNumber: data.invoiceNumber,
  //           amount: data.amount
  //         }];
  //       }

  //       // 5. Create payment record
  //       const paymentRecord = {
  //         customerId: data.customerId,
  //         customerName: data.customerName,
  //         receiptNumber: data.receiptNumber || `PAY-${Date.now()}`,
  //         amount: data.amount,
  //         date: data.date ? new Date(data.date) : new Date(),
  //         type: 'credit',
  //         paymentMethod: data.paymentMethod || 'cash',
  //         notes: data.notes || '', //@ts-ignore  
  //         previousBalance: customer.balance,
  //         newBalance: newBalance,
  //         invoiceNumber: data.applyToInvoice ? data.invoiceNumber : null,
  //         appliedTo,
  //         createdAt: data.createdAt
  //       };

  //       // 6. Perform operations sequentially with error handling
  //       let operationsCompleted = 0;
  //       let errorOccurred = false;
  //       let error = null;

  //       try {
  //         // Save payment record
  //         await database.customers_payments.insert(paymentRecord);
  //         operationsCompleted++;

  //         // Update customer balance
  //         await database.customers.update(
  //           { _id: data.customerId },
  //           { $set: { balance: newBalance } },
  //           {}
  //         );
  //         operationsCompleted++;

  //         // Update invoice if applicable
  //         if (data.applyToInvoice && data.invoiceNumber && invoiceToUpdate) {
  //           const newPaidAmount = invoiceToUpdate.amountPaid + data.amount;
  //           const newPaymentStatus = newPaidAmount >= invoiceToUpdate.total ? 'paid' :
  //             newPaidAmount > 0 ? 'partial' : 'unpaid';

  //           await database.invoices.update(
  //             { _id: invoiceToUpdate._id },
  //             {
  //               $set: {
  //                 amountPaid: newPaidAmount,
  //                 paymentStatus: newPaymentStatus
  //               },
  //               $push: {
  //                 'loanDetails.paymentHistory': {
  //                   date: new Date(),
  //                   amount: data.amount,
  //                   receiptNumber: data.receiptNumber
  //                 }
  //               }
  //             },
  //             {}
  //           );
  //           operationsCompleted++;
  //         }

  //         return {
  //           success: true,
  //           newBalance,
  //           receiptNumber: paymentRecord.receiptNumber,
  //           message: 'Payment recorded successfully'
  //         };
  //       } catch (err) {
  //         errorOccurred = true;
  //         error = err;

  //         // Attempt to rollback completed operations
  //         try {
  //           if (operationsCompleted >= 1) {
  //             // Remove payment record if it was created
  //             //@ts-ignore  
  //             await database.customers_payments.remove({ _id: paymentRecord._id }, {});
  //           }
  //           if (operationsCompleted >= 2) {
  //             // Revert customer balance if it was updated
  //             await database.customers.update(
  //               { _id: data.customerId },//@ts-ignore  
  //               { $set: { balance: customer.balance } },
  //               {}
  //             );
  //           }
  //           // No need to revert invoice update if we didn't get that far
  //         } catch (rollbackErr) {
  //           console.error('Rollback failed:', rollbackErr);
  //         }

  //         throw error;
  //       }
  //     } catch (error) {
  //       console.error('Payment error:', error);
  //       return {
  //         success: false,
  //         message: error.message || 'Failed to record payment'
  //       };
  //     }
  //   });

  //   ipcMain.handle('customers-statements', async (_, data) => {
  //   try {
  //     // Fetch invoices, payments, and reversals
  //     const invoices = await database.invoices.find({ customerId: data.id });
  //     const payments = await database.customers_payments.find({ customerId: data.id });
  //     const reversals = await database.invoice_reversals.find({ customerId: data.id });

  //     // Combine and format the data
  //     const statements = [
  //       ...invoices.map(invoice => ({
  //         ...invoice,
  //         type: 'debit', //@ts-ignore
  //         amount: invoice.total,//@ts-ignore
  //         date: invoice.date,//@ts-ignore
  //         invoiceNumber: invoice.invoiceNumber,//@ts-ignore
  //         description: 'Invoice',//@ts-ignore
  //         newBalance: invoice.balanceAfter || invoice.customerNewBalance || 0,//@ts-ignore
  //         customerNewBalance: invoice.customerNewBalance,//@ts-ignore
  //         customerPrevBalance: invoice.customerPrevBalance,//@ts-ignore
  //         items: invoice.items,//@ts-ignore
  //         loadingCost: invoice.loadingCost,//@ts-ignore
  //         original_amount: invoice.original_amount,//@ts-ignore
  //         paymentStatus: invoice.paymentStatus || //@ts-ignore
  //                       (invoice.amountPaid >= invoice.total ? 'paid' ://@ts-ignore 
  //                        invoice.amountPaid > 0 ? 'partial' : 'unpaid'),//@ts-ignore
  //         amountPaid: invoice.amountPaid || 0
  //       })),
  //       ...payments.map(payment => ({
  //         ...payment,
  //         type: 'credit',
  //         description: 'Payment',//@ts-ignore
  //         newBalance: payment.newBalance || 0
  //       })),
  //       ...reversals.map(reversal => ({
  //         ...reversal,
  //         type: 'reversal',//@ts-ignore
  //         description: `Reversal of invoice #${reversal.invoiceNumber}`,//@ts-ignore
  //         newBalance: reversal.newBalance || 0
  //       }))
  //     ];

  //     // Sort by date with proper timestamp comparison
  //     statements.sort((a, b) => {//@ts-ignore
  //       const dateA = new Date(a.date || a.createdAt).getTime();//@ts-ignore
  //       const dateB = new Date(b.date || b.createdAt).getTime();
  //       return dateB - dateA; // descending order
  //     });

  //     return statements;
  //   } catch (error) {
  //     console.error('Error fetching statements:', error);
  //     return [];
  //   }
  // });

  ipcMain.handle('create-full-invoice', async (_, payload) => {
    const { invoiceData, saleType, customerId, total, items } = payload;

    try {
      // An invoice number is the identity of the form currently on screen.  When
      // it has already been saved, undo its effects before applying the revision.
      const existingInvoice = await database.invoices.findOne({
        invoiceNumber: invoiceData.invoiceNumber
      });

      if (existingInvoice) {
        // Do not silently overwrite an invoice which already has recorded payments.
        // Those payments need the dedicated invoice-edit/payment workflow.
        //@ts-ignore
        if ((existingInvoice.amountPaid || 0) > 0) {
          throw new Error('This invoice has payments and cannot be replaced. Use invoice history to edit it.');
        }

        // Validate the replacement against stock after the old sale is restored.
        for (const item of items) {
          const stockItem = await database.stock.findOne({ _id: item._id });
          if (!stockItem) throw new Error(`Stock item ${item.name || item._id} no longer exists`);
          //@ts-ignore
          const previousQty = (existingInvoice.items || [])
            .filter(oldItem => oldItem._id === item._id)
            .reduce((sum, oldItem) => sum + (oldItem.qty || 0), 0);
          //@ts-ignore
          if ((stockItem.qty || 0) + previousQty < item.qty) {
            throw new Error(`Insufficient stock for ${item.name}`);
          }
        }

        // Restore inventory and the previous loan balance, then remove the old
        // invoice and its generated statement before saving the revision.
        //@ts-ignore
        for (const item of existingInvoice.items || []) {
          await database.stock.update({ _id: item._id }, { $inc: { qty: item.qty } });
        }
        //@ts-ignore
        if (existingInvoice.saleType === 'loan' && existingInvoice.customerId) {
          await database.customers.update(
            //@ts-ignore
            { _id: existingInvoice.customerId },
            //@ts-ignore
            { $inc: { balance: -(existingInvoice.total || 0) } }
          );
        }
        await database.customers_payments.remove({
          type: 'invoice',
          invoiceNumber: invoiceData.invoiceNumber
        }, { multi: true });
        //@ts-ignore
        await database.invoices.remove({ _id: existingInvoice._id }, {});
      } else {
        // A new sale must have enough stock before any records are written.
        for (const item of items) {
          const stockItem = await database.stock.findOne({ _id: item._id });
          if (!stockItem) throw new Error(`Stock item ${item.name || item._id} no longer exists`);
          //@ts-ignore
          if ((stockItem.qty || 0) < item.qty) throw new Error(`Insufficient stock for ${item.name}`);
        }
      }

      // 1. Insert invoice
      const invoiceWithLoanDetails = {
        ...invoiceData,
        amountPaid: 0,
        paymentStatus: 'unpaid',
        loanDetails: saleType === 'loan' ? {
          remainingAmount: total,
          paymentHistory: []
        } : null
      };

      const insertedInvoice = await database.invoices.insert(invoiceWithLoanDetails);

      // 2. Create statement record
      const statementRecord = {
        type: 'invoice',
        customerId: invoiceData.customerId,
        customerName: invoiceData.customerName,
        invoiceNumber: invoiceData.invoiceNumber,
        date: invoiceData.date || new Date(),
        amount: total,
        items: items.map(item => ({
          _id: item._id,
          name: item.name,
          qty: item.qty,
          price: item.rate,
          amount: item.amount
        })),
        loadingCost: invoiceData.loadingCost || 0,
        previousBalance: invoiceData.customerPrevBalance || 0,
        newBalance: invoiceData.customerNewBalance || 0,
        paymentStatus: 'unpaid',
        status: 'active',
        createdAt: new Date(),
        metadata: {
          originalInvoice: insertedInvoice
        }
      };

      await database.customers_payments.insert(statementRecord);

      // 3. Update customer balance (if loan)
      if (saleType === 'loan' && customerId) {
        await database.customers.update(
          { _id: customerId },
          { $inc: { balance: total } }
        );
      }

      // 4. Deduct stock quantities
      for (const item of items) {
        await database.stock.update(
          { _id: item._id },
          { $inc: { qty: -item.qty, }, $set: { std: item.std } }
        );
      }

      return { success: true, invoice: insertedInvoice };
    } catch (err) {
      console.error('Atomic invoice creation failed:', err.message);
      throw new Error(err.message || 'Failed to create invoice');
    }
  });

  // 2. Invoice Update
  // ipcMain.handle('update-invoice-with-balance-stock', async (_, { newInvoice, originalInvoice }) => {
  //   try {
  //     // Validate inputs
  //     if (!newInvoice || !originalInvoice) {
  //       throw new Error('Missing invoice data');
  //     }

  //     // Check if invoice is fully paid
  //     if (originalInvoice.paymentStatus === 'paid' ||
  //       originalInvoice.paymentStatus === 'partial' ||
  //       (originalInvoice.amountPaid || 0) >= originalInvoice.total) {
  //       throw new Error('Cannot update a fully or partial paid invoice');
  //     }

  //     // Get customer and validate
  //     const customer = await database.customers.findOne({ _id: newInvoice.customerId });
  //     if (!customer) throw new Error(`Customer ${newInvoice.customerId} not found`);



  //     // Check for payments against this invoice
  //     const invoicePayments = await database.customers_payments.find({
  //       'appliedTo.invoiceNumber': originalInvoice.invoiceNumber,
  //       type: 'credit'
  //     });

  //     // Calculate total payments
  //     const totalPayments = invoicePayments.reduce((sum, payment) => { //@ts-ignore
  //       const applied = payment.appliedTo?.find(a => a.invoiceNumber === originalInvoice.invoiceNumber);
  //       return sum + (applied?.amount || 0);
  //     }, 0);

  //     // Validate the update won't create negative balance
  //     if (newInvoice.total < totalPayments) {
  //       throw new Error(
  //         `Cannot reduce invoice below paid amount (Rs. ${totalPayments.toLocaleString()}). ` +
  //         `Current total: Rs. ${originalInvoice.total.toLocaleString()}, ` +
  //         `Attempted new total: Rs. ${newInvoice.total.toLocaleString()}`
  //       );
  //     }

  //     // Calculate differences
  //     const balanceDifference = newInvoice.total - originalInvoice.total;
  //     const stockDifferences = newInvoice.items.map((item, i) => ({
  //       itemId: item._id,
  //       difference: item.qty - (originalInvoice.items[i]?.qty || 0)
  //     }));


  //     // Check if update would make customer balance negative (for loan invoices)
  //     if (newInvoice.saleType === 'loan') { //@ts-ignore
  //       const projectedBalance = customer.balance + balanceDifference;
  //       if (projectedBalance < 0) {
  //         throw new Error(
  //           `Update would create negative customer balance\n` + //@ts-ignore
  //           `Current balance: Rs. ${customer.balance.toLocaleString()}\n` +
  //           `Adjustment amount: Rs. ${balanceDifference.toLocaleString()}\n` +
  //           `Projected balance: Rs. ${projectedBalance.toLocaleString()}`
  //         );
  //       }
  //     }

  //     // Create statement record for the update
  //     const updateStatement = {
  //       type: 'invoice_update',
  //       customerId: newInvoice.customerId,
  //       customerName: newInvoice.customerName,
  //       invoiceNumber: newInvoice.invoiceNumber,
  //       date: new Date(),
  //       previousAmount: originalInvoice.total,
  //       newAmount: newInvoice.total,
  //       difference: balanceDifference,
  //       items: newInvoice.items.map(item => ({
  //         _id: item._id,
  //         name: item.name,
  //         qty: item.qty,
  //         price: item.price,
  //         amount: item.qty * item.price
  //       })),
  //       loadingCost: newInvoice.loadingCost || 0,//@ts-ignore
  //       previousBalance: customer.balance,//@ts-ignore
  //       newBalance: customer.balance + balanceDifference,
  //       paymentStatus: totalPayments >= newInvoice.total ? 'paid' :
  //         totalPayments > 0 ? 'partial' : 'unpaid',
  //       status: 'active',
  //       createdAt: new Date(),
  //       metadata: {
  //         originalInvoice: originalInvoice,
  //         updatedInvoice: newInvoice,
  //         changes: {
  //           total: { from: originalInvoice.total, to: newInvoice.total },
  //           items: newInvoice.items.map((item, i) => ({
  //             itemId: item._id,
  //             qty: { from: originalInvoice.items[i]?.qty, to: item.qty },
  //             price: { from: originalInvoice.items[i]?.price, to: item.price }
  //           }))
  //         }
  //       }
  //     };

  //     await database.customers_payments.insert(updateStatement);

  //     // Update stock quantities
  //     for (const { itemId, difference } of stockDifferences) {
  //       await database.stock.updateOne(
  //         { _id: itemId },
  //         { $inc: { qty: -difference } }
  //       );
  //     }

  //     // Handle financial adjustments for loan invoices
  //     // if (newInvoice.saleType === 'loan' && balanceDifference !== 0) {
  //     //   // Create adjustment record
  //     //   const adjustmentRecord = {
  //     //     customerId: newInvoice.customerId,//@ts-ignore
  //     //     customerName: customer.name,
  //     //     receiptNumber: `ADJ-${newInvoice.invoiceNumber}`,
  //     //     amount: Math.abs(balanceDifference),
  //     //     date: new Date(),
  //     //     type: balanceDifference > 0 ? 'invoice_adjustment' : 'payment',
  //     //     notes: `Adjusted from Rs. ${originalInvoice.total.toLocaleString()} to Rs. ${newInvoice.total.toLocaleString()}`,//@ts-ignore
  //     //     previousBalance: customer.balance,//@ts-ignore
  //     //     newBalance: customer.balance + balanceDifference,
  //     //     invoiceNumber: newInvoice.invoiceNumber,
  //     //     affectsInvoice: newInvoice.invoiceNumber,
  //     //     createdAt: new Date()
  //     //   };

  //     //   await database.customers_payments.insert(adjustmentRecord);

  //     //   // Update customer balance
  //     //   //@ts-ignore
  //     //   const newBalance = Math.max(customer.balance + balanceDifference, 0);
  //     //   await database.customers.updateOne(
  //     //     { _id: newInvoice.customerId },
  //     //     { $set: { balance: newBalance } }
  //     //   );
  //     // }

  //     // Final invoice update
  //     await database.invoices.updateOne(
  //       { _id: originalInvoice._id },
  //       {
  //         $set: {
  //           ...newInvoice,
  //           originalTotal: originalInvoice.originalTotal || originalInvoice.total,
  //           amountPaid: totalPayments,
  //           paymentStatus: totalPayments >= newInvoice.total ? 'paid' :
  //             totalPayments > 0 ? 'partial' : 'unpaid',
  //           status: 'edited',
  //           history: [
  //             ...(originalInvoice.history || []),
  //             {
  //               date: new Date(),
  //               changes: {
  //                 total: { from: originalInvoice.total, to: newInvoice.total },
  //                 items: newInvoice.items.map((item, i) => ({
  //                   itemId: item._id,
  //                   qty: { from: originalInvoice.items[i]?.qty, to: item.qty },
  //                   price: { from: originalInvoice.items[i]?.price, to: item.price }
  //                 }))
  //               },
  //               updatedBy: 'system'
  //             }
  //           ]
  //         }
  //       }
  //     );

  //     return {
  //       success: true,//@ts-ignore
  //       newBalance: customer.balance + balanceDifference,
  //       message: 'Invoice updated successfully'
  //     };
  //   } catch (error) {
  //     console.error('Invoice update error:', error);
  //     return {
  //       success: false,
  //       message: error.message || 'Failed to update invoice'
  //     };
  //   }
  // });

  ipcMain.handle('update-invoice-with-balance-stock', async (_, { newInvoice, originalInvoice }) => {
    try {
      // Validate inputs
      if (!newInvoice || !originalInvoice) {
        throw new Error('Missing invoice data');
      }

      // Check if invoice is fully paid
      if (originalInvoice.paymentStatus === 'paid' ||
        originalInvoice.paymentStatus === 'partial' ||
        (originalInvoice.amountPaid || 0) >= originalInvoice.total) {
        throw new Error('Cannot update a fully or partial paid invoice');
      }

      // Only get customer for loan invoices
      let customer = null;
      if (newInvoice.saleType === 'loan') {
        customer = await database.customers.findOne({ _id: newInvoice.customerId });
        if (!customer) throw new Error(`Customer ${newInvoice.customerId} not found`);
      }

      // Check for payments against this invoice
      const invoicePayments = await database.customers_payments.find({
        'appliedTo.invoiceNumber': originalInvoice.invoiceNumber,
        type: 'credit'
      });

      // Calculate total payments
      const totalPayments = invoicePayments.reduce((sum, payment) => { //@ts-ignore
        const applied = payment.appliedTo?.find(a => a.invoiceNumber === originalInvoice.invoiceNumber);
        return sum + (applied?.amount || 0);
      }, 0);

      // Validate the update won't create negative balance
      if (newInvoice.total < totalPayments) {
        throw new Error(
          `Cannot reduce invoice below paid amount (Rs. ${totalPayments.toLocaleString()}). ` +
          `Current total: Rs. ${originalInvoice.total.toLocaleString()}, ` +
          `Attempted new total: Rs. ${newInvoice.total.toLocaleString()}`
        );
      }

      // Calculate differences
      const balanceDifference = newInvoice.total - originalInvoice.total;
      const stockDifferences = newInvoice.items.map((item, i) => ({
        itemId: item._id,
        difference: item.qty - (originalInvoice.items[i]?.qty || 0)
      }));

      // Handle financial adjustments only for loan invoices
      if (newInvoice.saleType === 'loan' && customer) {
        // Check if update would make customer balance negative
        //@ts-ignore
        const projectedBalance = customer.balance + balanceDifference;
        if (projectedBalance < 0) {
          throw new Error(
            `Update would create negative customer balance\n` + //@ts-ignore
            `Current balance: Rs. ${customer.balance.toLocaleString()}\n` +
            `Adjustment amount: Rs. ${balanceDifference.toLocaleString()}\n` +
            `Projected balance: Rs. ${projectedBalance.toLocaleString()}`
          );
        }

        // Update customer balance for loan invoices
        //@ts-ignore
        const newBalance = customer.balance + balanceDifference;
        await database.customers.updateOne(
          { _id: newInvoice.customerId },
          { $set: { balance: newBalance } }
        );
      }

      // Create statement record for the update (only for loan invoices)
      if (newInvoice.saleType === 'loan') {
        const updateStatement = {
          type: 'invoice_update',
          customerId: newInvoice.customerId,
          customerName: newInvoice.customerName,
          invoiceNumber: newInvoice.invoiceNumber,
          date: new Date(),
          previousAmount: originalInvoice.total,
          newAmount: newInvoice.total,
          difference: balanceDifference,
          items: newInvoice.items.map(item => ({
            _id: item._id,
            name: item.name,
            qty: item.qty,
            price: item.price,
            amount: item.qty * item.price
          })),
          loadingCost: newInvoice.loadingCost || 0,
          //@ts-ignore
          previousBalance: customer?.balance || 0,
          newBalance: newInvoice.saleType === 'loan' ?
            //@ts-ignore 
            (customer?.balance || 0) + balanceDifference : 0,
          paymentStatus: totalPayments >= newInvoice.total ? 'paid' :
            totalPayments > 0 ? 'partial' : 'unpaid',
          status: 'active',
          createdAt: new Date(),
          metadata: {
            originalInvoice: originalInvoice,
            updatedInvoice: newInvoice,
            changes: {
              total: { from: originalInvoice.total, to: newInvoice.total },
              items: newInvoice.items.map((item, i) => ({
                itemId: item._id,
                qty: { from: originalInvoice.items[i]?.qty, to: item.qty },
                price: { from: originalInvoice.items[i]?.price, to: item.price }
              }))
            }
          }
        };

        await database.customers_payments.insert(updateStatement);
      }

      // Update stock quantities (for both loan and cash sales)
      for (const { itemId, difference } of stockDifferences) {
        await database.stock.updateOne(
          { _id: itemId },
          { $inc: { qty: -difference } }
        );
      }

      // Final invoice update
      await database.invoices.updateOne(
        { _id: originalInvoice._id },
        {
          $set: {
            ...newInvoice,
            originalTotal: originalInvoice.originalTotal || originalInvoice.total,
            amountPaid: totalPayments,
            paymentStatus: totalPayments >= newInvoice.total ? 'paid' :
              totalPayments > 0 ? 'partial' : 'unpaid',
            status: 'edited',
            history: [
              ...(originalInvoice.history || []),
              {
                date: new Date(),
                changes: {
                  total: { from: originalInvoice.total, to: newInvoice.total },
                  items: newInvoice.items.map((item, i) => ({
                    itemId: item._id,
                    qty: { from: originalInvoice.items[i]?.qty, to: item.qty },
                    price: { from: originalInvoice.items[i]?.price, to: item.price }
                  }))
                },
                updatedBy: 'system'
              }
            ]
          }
        }
      );

      return {
        success: true,
        newBalance: newInvoice.saleType === 'loan' ?
          //@ts-ignore 
          (customer?.balance || 0) + balanceDifference : 0,
        message: 'Invoice updated successfully'
      };
    } catch (error) {
      console.error('Invoice update error:', error);
      return {
        success: false,
        message: error.message || 'Failed to update invoice'
      };
    }
  });

  // 3. Invoice Reversal
  // 2. Invoice Reversal
  ipcMain.handle('reverse-sale', async (_, sale) => {
    try {
      // Validate input
      if (!sale || !sale._id) {
        throw new Error('Invalid sale data');
      }

      // Check if invoice is fully paid
      if (sale.paymentStatus === 'paid' ||
        sale.paymentStatus === 'partial' ||
        (sale.amountPaid || 0) >= sale.total) {
        throw new Error('Cannot reverse a fully or partial paid invoice');
      }

      // Check for payments against this invoice (only for loan sales)
      if (sale.saleType === 'loan') {
        const invoicePayments = await database.customers_payments.find({
          'appliedTo.invoiceNumber': sale.invoiceNumber,
          type: 'credit'
        });

        // Calculate total payments
        const totalPayments = invoicePayments.reduce((sum, payment) => {//@ts-ignore
          const applied = payment.appliedTo?.find(a => a.invoiceNumber === sale.invoiceNumber);
          return sum + (applied?.amount || 0);
        }, 0);

        // Prevent reversal if payments exist
        if (totalPayments > 0) {
          throw new Error(
            `Cannot reverse invoice #${sale.invoiceNumber} because ` +
            `Rs. ${totalPayments.toLocaleString()} has already been paid. ` +
            `Please refund payments first.`
          );
        }
      }

      // Get customer current balance (only for loan sales)
      let currentBalance = 0;
      if (sale.saleType === 'loan' && sale.customerId) {
        const customer = await database.customers.findOne({ _id: sale.customerId });
        if (!customer) throw new Error('Customer not found');
        //@ts-ignore
        currentBalance = customer.balance || 0;

        // Check if reversal would make customer balance negative
        const projectedBalance = currentBalance - sale.total;
        if (projectedBalance < 0) {
          throw new Error(
            `Reversal would create negative customer balance\n` +
            `Current balance: Rs. ${currentBalance.toLocaleString()}\n` +
            `Reversal amount: Rs. ${sale.total.toLocaleString()}\n` +
            `Projected balance: Rs. ${projectedBalance.toLocaleString()}`
          );
        }
      }

      // Create reversal statement (only for loan sales)
      if (sale.saleType === 'loan') {
        const reversalStatement = {
          type: 'reversal',
          customerId: sale.customerId,
          customerName: sale.customerName,
          invoiceNumber: sale.invoiceNumber,
          date: new Date(),
          originalAmount: sale.total,
          previousBalance: currentBalance,
          newBalance: currentBalance - sale.total,
          paymentStatus: 'reversed',
          status: 'active',
          createdAt: new Date(),
          metadata: {
            originalInvoice: sale,
            reversalReason: 'Manual reversal'
          }
        };

        await database.customers_payments.insert(reversalStatement);
      }

      // Mark as reversed
      await database.invoices.removeOne(
        { _id: sale._id }, {}
      );

      // Restore stock quantities (for both loan and cash sales)
      for (const item of sale.items) {
        await database.stock.updateOne(
          { _id: item._id },
          { $inc: { qty: item.qty } }
        );
      }

      // Adjust customer balance only if loan
      if (sale.saleType === 'loan' && sale.customerId) {
        await database.customers.updateOne(
          { _id: sale.customerId },
          { $inc: { balance: -sale.total } }
        );
      }

      return {
        success: true,
        message: 'Invoice reversed successfully'
      };
    } catch (error) {
      console.error('Reversal error:', error);
      return {
        success: false,
        message: error.message || 'Failed to reverse sale'
      };
    }
  });

  // 4. Record Payment
  ipcMain.handle('record-customer-payment', async (_, data) => {
    try {
      // 1. Validate input
      if (!data.customerId || !data.customerName || typeof data.amount !== 'number' || data.amount <= 0) {
        throw new Error('Invalid payment data');
      }

      // 2. Get customer
      const customer = await database.customers.findOne({ _id: data.customerId });
      if (!customer) throw new Error('Customer not found');

      // 3. Validate balance won't go negative
      //@ts-ignore
      const newBalance = customer.balance - data.amount;
      if (newBalance < 0) {
        throw new Error(
          `Payment would create negative balance\n` + //@ts-ignore
          `Current balance: Rs. ${customer.balance.toLocaleString()}\n` +
          `Payment amount: Rs. ${data.amount.toLocaleString()}`
        );
      }

      let invoiceToUpdate = null;
      let appliedTo = [];

      // 4. Handle invoice-specific payment if applicable
      if (data.applyToInvoice && data.invoiceNumber) {
        invoiceToUpdate = await database.invoices.findOne({
          invoiceNumber: data.invoiceNumber,
          customerId: data.customerId
        });

        if (!invoiceToUpdate) {
          throw new Error(`Invoice #${data.invoiceNumber} not found for this customer`);
        }

        const remainingAmount = invoiceToUpdate.total - (invoiceToUpdate.amountPaid || 0);
        if (data.amount > remainingAmount) {
          throw new Error(
            `Payment exceeds remaining invoice amount\n` +
            `Invoice total: Rs. ${invoiceToUpdate.total.toLocaleString()}\n` +
            `Already paid: Rs. ${(invoiceToUpdate.amountPaid || 0).toLocaleString()}\n` +
            `Remaining: Rs. ${remainingAmount.toLocaleString()}\n` +
            `Attempted payment: Rs. ${data.amount.toLocaleString()}`
          );
        }

        appliedTo = [{
          invoiceNumber: data.invoiceNumber,
          amount: data.amount
        }];
      }

      // 5. Create SINGLE payment record (combining both purposes)
      const paymentRecord = {
        type: 'payment',
        customerId: data.customerId,
        customerName: data.customerName,
        receiptNumber: data.receiptNumber || `PAY-${Date.now()}`,
        amount: data.amount,
        date: data.date ? new Date(data.date) : new Date(),
        paymentMethod: data.paymentMethod || 'cash',
        notes: data.notes || '',//@ts-ignore
        previousBalance: customer.balance,
        newBalance: newBalance,
        invoiceNumber: data.applyToInvoice ? data.invoiceNumber : null,
        appliedTo,
        status: 'active',
        createdAt: new Date(),
        metadata: {
          paymentDetails: {
            originalData: data
          }
        }
      };

      // 6. Insert the single record
      await database.customers_payments.insert(paymentRecord);

      // 7. Update customer balance
      await database.customers.update(
        { _id: data.customerId },
        { $set: { balance: newBalance } }
      );

      // 8. Update invoice if applicable
      if (data.applyToInvoice && data.invoiceNumber && invoiceToUpdate) {
        const newPaidAmount = (invoiceToUpdate.amountPaid || 0) + data.amount;
        const newPaymentStatus = newPaidAmount >= invoiceToUpdate.total ? 'paid' :
          newPaidAmount > 0 ? 'partial' : 'unpaid';

        await database.invoices.update(
          { _id: invoiceToUpdate._id },
          {
            $set: {
              amountPaid: newPaidAmount,
              paymentStatus: newPaymentStatus
            },
            $push: {
              'loanDetails.paymentHistory': {
                date: new Date(),
                amount: data.amount,
                receiptNumber: paymentRecord.receiptNumber
              }
            }
          }
        );
      }

      return {
        success: true,
        newBalance,
        receiptNumber: paymentRecord.receiptNumber,
        message: 'Payment recorded successfully'
      };
    } catch (error) {
      console.error('Payment error:', error);
      return {
        success: false,
        message: error.message || 'Failed to record payment'
      };
    }
  });

  // 5. Get Customer Statements
  ipcMain.handle('customers-statements', async (_, { id }) => {
    try {
      const statements = await database.customers_payments.find({ customerId: id }).sort({ date: -1 });
      return statements;
    } catch (error) {
      console.error('Error fetching statements:', error);
      return [];
    }
  });

  ipcMain.handle('delete-customer', (_, id) => {
    console.log(id)
    return database.customers.remove({ _id: id }, {});
  })

  ipcMain.handle('number-of-total-customers', () => {
    return database.customers.count({});
  })


  ipcMain.handle('print', async () => {
    const win = new BrowserWindow({
      show: false, // don't show the window
      webPreferences: {
        contextIsolation: true,
      },
    })

    const invoicePath = `file://${path.join(__dirname, '../resources/print.html')}`
    await win.loadURL(invoicePath)

    console.log('✅ Invoice template loaded. Printing...')

    // Optional: wait for layout to stabilize
    await new Promise((r) => setTimeout(r, 300))

    win.webContents.print(
      { silent: false, printBackground: true },
      (success, failureReason) => {
        if (!success) {
          console.error('❌ Print failed:', failureReason)
        } else {
          console.log('✅ Invoice printed.')
        }

        win.close()
      }
    )
  })

  // For Backup and Restore data
  ipcMain.handle('select-backup-location', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory', 'createDirectory'],
        title: 'Select Backup Location',
        buttonLabel: 'Select Folder'
      });

      if (!result.canceled && result.filePaths.length > 0) {
        return {
          success: true,
          path: result.filePaths[0]
        };
      }
      return {
        success: false,
        message: 'No folder selected'
      };
    } catch (error) {
      console.error('Error selecting backup location:', error);
      return {
        success: false,
        message: error.message
      };
    }
  });

  ipcMain.handle('perform-backup', async (event, { destination }) => {
    try {
      // Get the database directory path
      const dbDir = path.join(app.getPath('userData'), 'data');

      // Create backup directory if it doesn't exist
      const backupDir = path.join(destination, 'aa_paper_agency_backup');
      await fs.ensureDir(backupDir);

      // Get all database files
      const files = await fs.readdir(dbDir);
      const dbFiles = files.filter(file => file.endsWith('.db'));

      // Copy each database file
      for (const file of dbFiles) {
        const sourcePath = path.join(dbDir, file);
        const destPath = path.join(backupDir, file);
        await fs.copy(sourcePath, destPath);
      }

      // Also copy any other important files if needed
      // await fs.copy(path.join(dbDir, 'otherfile.json'), path.join(backupDir, 'otherfile.json'));

      return { success: true, message: `Backup completed to ${backupDir}` };
    } catch (error) {
      return { success: false, message: error.message };
    }
  });


  ipcMain.handle('select-restore-files', async () => {
    try {
      const result = await dialog.showOpenDialog({
        properties: ['openFile', 'multiSelections'],
        title: 'Select Database Files to Restore',
        buttonLabel: 'Select',
        filters: [
          { name: 'Database Files', extensions: ['db'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });

      if (!result.canceled && result.filePaths.length > 0) {
        return {
          success: true,
          files: result.filePaths
        };
      }
      return {
        success: false,
        message: 'No files selected'
      };
    } catch (error) {
      console.error('Error selecting restore files:', error);
      return {
        success: false,
        message: error.message
      };
    }
  });

  ipcMain.handle('perform-restore', async (event, { files }) => {
    try {
      if (!files || !Array.isArray(files) || files.length === 0) {
        throw new Error('No files selected for restore');
      }

      const dbDir = path.join(app.getPath('userData'), 'data');

      // Create backup of current databases before restore
      const backupDir = path.join(app.getPath('temp'), `aa_paper_pre_restore_${Date.now()}`);
      await fs.ensureDir(backupDir);

      // Backup existing files
      const existingFiles = await fs.readdir(dbDir);
      const existingDbFiles = existingFiles.filter(file => file.endsWith('.db'));

      for (const file of existingDbFiles) {
        await fs.copy(
          path.join(dbDir, file),
          path.join(backupDir, file)
        );
      }

      // Restore selected files
      let restoredCount = 0;
      const errors = [];

      for (const sourcePath of files) {
        try {
          const fileName = path.basename(sourcePath);
          const destPath = path.join(dbDir, fileName);

          await fs.copy(sourcePath, destPath);
          restoredCount++;
        } catch (error) {
          errors.push(`Failed to restore ${path.basename(sourcePath)}: ${error.message}`);
        }
      }

      if (errors.length > 0) {
        return {
          success: false,
          message: `Restored ${restoredCount}/${files.length} files. Errors: ${errors.join('; ')}. 
        Original databases backed up to: ${backupDir}`
        };
      }

      return {
        success: true,
        message: `Successfully restored ${restoredCount} files. 
      Original databases backed up to: ${backupDir}`
      };

    } catch (error) {
      return {
        success: false,
        message: `Restore failed: ${error.message}`
      };
    }
  });


  // for Ledgers 
  // Enhanced Ledgers API with Stock Management
  ipcMain.handle('get-all-ledger-entries', async () => {
    try {
      // @ts-ignore - NeDB types
      const docs = await database.purchaserLedgers.find({}).sort({ date: 1 });

      // Calculate running balance
      return docs;
    } catch (error) {
      console.error('Error fetching ledger entries:', error);
      throw new Error('Failed to fetch ledger entries');
    }
  });

  ipcMain.handle('add-ledger-entry', async (_, entry) => {
    try {
      // Validate required fields
      if (!entry.purchaserName || !entry.date || !entry.invoiceNo) {
        throw new Error('Missing required fields');
      }

      // Validate items
      if (!entry.items || !Array.isArray(entry.items) || entry.items.length === 0) {
        throw new Error('At least one item is required');
      }

      // Calculate debit from items if not provided
      if (!entry.debit) {
        entry.debit = entry.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
      }

      // Set initial balance (assuming this is a new entry)
      entry.balance = entry.debit - (entry.credit || 0);

      // Update stock quantities for each item
      for (const item of entry.items) {
        const stockItem = await database.stock.findOne({ _id: item._id });
        if (!stockItem) {
          throw new Error(`Stock item ${item._id} not found`);
        }
        //@ts-ignore
        const newQuantity = stockItem.qty + item.quantity;
        await database.stock.updateOne(
          { _id: item._id },
          { $set: { qty: newQuantity } }
        );
      }

      // If this is a supplier transaction, update their balance
      if (entry.supplierId) {
        const supplier = await database.suppliers.findOne({ _id: entry.supplierId });
        if (supplier) {
          const balanceChange = entry.debit - (entry.credit || 0);//@ts-ignore
          const newBalance = (supplier.balance || 0) + balanceChange;
          await database.suppliers.update(
            { _id: entry.supplierId },
            { $set: { balance: newBalance } }
          );
        }
      }

      // @ts-ignore - NeDB types
      const newDoc = await database.purchaserLedgers.insert(entry);
      return newDoc;
    } catch (error) {
      console.error('Error adding ledger entry:', error);
      throw error;
    }
  });

  //@ts-ignore
  // In your main process (electron.js or wherever your IPC handlers are):

  ipcMain.handle('update-purchase-entry', async (_, { _id, ...rest }) => {
    try {
      // Get the original entry
      const originalEntry = await database.purchaserLedgers.findOne({ _id });
      if (!originalEntry) throw new Error('Original ledger entry not found');

      // Calculate financial changes
      //@ts-ignore
      const originalNet = (originalEntry.debit || 0) - (originalEntry.credit || 0);//@ts-ignore
      const newNet = (rest.debit || originalEntry.debit || 0) - (rest.credit || originalEntry.credit || 0);
      const balanceChange = newNet - originalNet;

      // Process stock changes for purchase entries
      //@ts-ignore
      if (originalEntry.type === 'purchase' && rest.items && Array.isArray(rest.items)) {
        // Create maps for efficient lookup
        const originalItemsMap = new Map();//@ts-ignore
        originalEntry.items?.forEach(item => {
          originalItemsMap.set(item._id, {
            quantity: item.quantity || 0,
            rate: item.rate || item.std || 0
          });
        });

        const newItemsMap = new Map();
        rest.items.forEach(item => {
          newItemsMap.set(item._id, {
            quantity: item.quantity || 0,
            rate: item.rate || item.std || 0
          });
        });

        // Process all affected items (both old and new)
        const allItemIds = new Set([
          ...Array.from(originalItemsMap.keys()),
          ...Array.from(newItemsMap.keys())
        ]);

        //@ts-ignore
        for (const itemId of allItemIds) {
          const stockItem = await database.stock.findOne({ _id: itemId });
          if (!stockItem) continue;

          const originalItem = originalItemsMap.get(itemId) || { quantity: 0, rate: 0 };
          const newItem = newItemsMap.get(itemId) || { quantity: 0, rate: 0 };

          const quantityDifference = newItem.quantity - originalItem.quantity;

          if (quantityDifference !== 0) {
            // For PURCHASES, we ADD the difference to stock
            // (if quantity increased in the edit, we need to add more to stock)
            //@ts-ignore
            const newStockQty = (stockItem.qty || 0) + quantityDifference;

            if (newStockQty < 0) {//@ts-ignore
              throw new Error(`Update would result in negative stock (${newStockQty}) for item ${stockItem.name}`);
            }

            // Update stock with the calculated difference
            await database.stock.update(
              { _id: itemId },
              { $inc: { qty: quantityDifference } }
            );
            //@ts-ignore
            console.log(`Stock updated for ${stockItem.name}: Original Qty: ${stockItem.qty} 
            Change: ${quantityDifference} 
            New Qty: ${newStockQty}`);
          }
        }
      }

      // Update the ledger entry
      const updatedEntry = await database.purchaserLedgers.update(
        { _id },
        { $set: rest },
        { returnUpdatedDocs: true }
      );

      // Update supplier balance if needed
      //@ts-ignore
      if (originalEntry.supplierId && balanceChange !== 0) {
        await database.suppliers.update(//@ts-ignore
          { _id: originalEntry.supplierId },
          { $inc: { balance: balanceChange } }
        );
      }

      return updatedEntry;
    } catch (error) {
      console.error('Error updating purchase entry:', error);
      throw error;
    }
  });

  ipcMain.handle('delete-ledger-entry', async (_, id) => {
    try {
      const entryToDelete = await database.purchaserLedgers.findOne({ _id: id });
      if (!entryToDelete) throw new Error('Ledger entry not found');

      // Calculate balance change to revert for supplier
      //@ts-ignore
      const balanceChange = -((entryToDelete.debit || 0) - (entryToDelete.credit || 0));

      // Revert stock quantities if this was a purchase
      //@ts-ignore
      if (entryToDelete.type === 'purchase' && entryToDelete.items) { //@ts-ignore
        for (const item of entryToDelete.items) {
          const stockItem = await database.stock.findOne({ _id: item._id });
          if (stockItem) {
            // Verify stock won't go negative
            //@ts-ignore
            const newQty = (stockItem.qty || 0) - (item.quantity || 0);
            if (newQty < 0) {
              throw new Error(`Cannot delete - would make stock negative for item ${item._id}`);
            }

            await database.stock.update(
              { _id: item._id },
              { $inc: { qty: -(item.quantity || 0) } }
            );
          }
        }
      }

      // Find and delete all related payments if this is a purchase
      //@ts-ignore
      if (entryToDelete.type === 'purchase' && entryToDelete.invoiceNo) {
        const relatedPayments = await database.purchaserLedgers.find({//@ts-ignore
          invoiceNo: entryToDelete.invoiceNo,
          type: 'payment'
        });

        for (const payment of relatedPayments) {
          // Reverse the payment's effect on supplier balance
          //@ts-ignore
          if (payment.supplierId) {
            await database.suppliers.update(//@ts-ignore
              { _id: payment.supplierId },//@ts-ignore
              { $inc: { balance: payment.credit || 0 } }
            );
          }
          // Delete the payment
          await database.purchaserLedgers.remove({ _id: payment._id }, {});
        }
      }

      // Update supplier balance if needed
      //@ts-ignore
      if (entryToDelete.supplierId) {
        await database.suppliers.update(//@ts-ignore
          { _id: entryToDelete.supplierId },
          { $inc: { balance: balanceChange } }
        );
      }

      // Hard delete the entry
      await database.purchaserLedgers.remove({ _id: id }, {});

      return true;
    } catch (error) {
      console.error('Error deleting ledger entry:', error);
      throw error;
    }
  });

  ipcMain.handle('get-next-ledger-invoice-number', async () => {
    try {
      // @ts-ignore - NeDB types
      const [lastEntry] = await database.purchaserLedgers.find({})
        .sort({ invoiceNo: -1 })
        .limit(1);

      //@ts-ignore  
      if (lastEntry?.invoiceNo && !isNaN(lastEntry.invoiceNo)) {
        //@ts-ignore
        return parseInt(lastEntry.invoiceNo) + 1;
      }

      return 1000; // Default starting number
    } catch (error) {
      console.error('Error getting next invoice number:', error);
      throw error;
    }
  });

  ipcMain.handle('export-ledger-entries', async (_, { filename, data }) => {
    try {
      if (!filename || !data) {
        throw new Error('Filename and data are required');
      }

      // Ensure the filename has a .csv extension
      if (!filename.endsWith('.csv')) {
        filename += '.csv';
      }

      const documentsPath = app.getPath('documents');
      const fullPath = path.join(documentsPath, filename);

      // Create the documents directory if it doesn't exist
      await fs.mkdir(documentsPath, { recursive: true });
      await fs.writeFile(fullPath, data, 'utf8');

      return { success: true, path: fullPath };
    } catch (error) {
      console.error('Error exporting ledger entries:', error);
      throw error;
    }
  });
  ipcMain.handle('get-purchases-for-item', async (_, { itemId }) => {
    try {
        // Find all purchase ledger entries that include this item
        const purchases = await database.purchaserLedgers.find({
            'items._id': itemId
        }).sort({ date: -1 }); // Sort by date descending
        
        return purchases;
    } catch (error) {
        console.error('Error fetching purchases for item:', error);
        throw error;
    }
});


  // Your existing imports and setup...

  // Add these IPC handlers
  ipcMain.handle('get-suppliers', async () => {
    try {
      const docs = await database.suppliers.find({});
      return docs;
    } catch (error) {
      console.error('Error getting suppliers:', error);
      throw error;
    }
  });
  ipcMain.handle('get-supplier-balance', async (_, supplierId) => {
    try {
      const supplier = await database.suppliers.findOne({ _id: supplierId });
      if (!supplier) throw new Error('Supplier not found');//@ts-ignore
      return supplier.balance || 0;
    } catch (error) {
      console.error('Error getting supplier balance:', error);
      throw error;
    }
  });

  ipcMain.handle('add-supplier', async (_, data) => {
    try {
      const newDoc = await database.suppliers.insert(data);
      return newDoc;
    } catch (error) {
      console.error('Error adding supplier:', error);
      throw error;
    }
  });

  ipcMain.handle('update-supplier', async (_, { _id, ...rest }) => {
    try {
      const updatedDoc = await database.suppliers.update(
        { _id },
        { $set: rest },
        { returnUpdatedDocs: true }
      );
      return updatedDoc;
    } catch (error) {
      console.error('Error updating supplier:', error);
      throw error;
    }
  });

  ipcMain.handle('delete-supplier', async (_, id) => {
    try {
      // @ts-ignore
      const numRemoved = await database.suppliers.remove({}, { _id: id });
      return numRemoved > 0;
    } catch (error) {
      console.error('Error deleting supplier:', error);
      throw error;
    }
  });
  // Add this IPC handler for getting supplier statements

  ipcMain.handle('get-supplier-statements', async (_, supplierId) => {
    try {
      // Get all non-deleted entries sorted by date and creation time
      const docs = await database.purchaserLedgers.find({
        supplierId,
        deleted: { $ne: true }
      }).sort({ date: 1, createdAt: 1 });

      // Group by invoice to calculate payment status and amounts
      const invoiceMap = new Map();
      docs.forEach(entry => {//@ts-ignore
        const invoiceNo = entry.invoiceNo || 'misc';
        if (!invoiceMap.has(invoiceNo)) {
          invoiceMap.set(invoiceNo, {
            total: 0,
            paid: 0,
            entries: []
          });
        }
        const invoice = invoiceMap.get(invoiceNo);//@ts-ignore
        if (entry.type === 'purchase') {//@ts-ignore
          invoice.total += entry.debit || 0;//@ts-ignore
        } else if (entry.type === 'payment') {//@ts-ignore
          invoice.paid += entry.credit || 0;
        }
        invoice.entries.push(entry);
      });

      // Calculate running balance and enhance statements
      let runningBalance = 0;
      const statements = [];

      // Process invoices in chronological order
      const sortedInvoices = Array.from(invoiceMap.entries())
        .sort(([_, a], [__, b]) => {//@ts-ignore
          return new Date(a.entries[0].date) - new Date(b.entries[0].date);
        });

      for (const [invoiceNo, invoiceData] of sortedInvoices) {
        // Sort entries within each invoice (purchases first, then payments)
        invoiceData.entries.sort((a, b) => {
          if (a.type === 'purchase' && b.type !== 'purchase') return -1;
          if (a.type !== 'purchase' && b.type === 'purchase') return 1; //@ts-ignore
          return new Date(a.date) - new Date(b.date);
        });

        // Add entries to statements with running balance
        for (const entry of invoiceData.entries) {
          runningBalance += (entry.debit || 0) - (entry.credit || 0);

          const statement = {
            ...entry,
            balance: runningBalance
          };

          if (entry.type === 'purchase') {
            statement.total = invoiceData.total;
            statement.amountPaid = invoiceData.paid;
            const remaining = invoiceData.total - invoiceData.paid;
            statement.paymentStatus = remaining <= 0 ? 'paid' :
              invoiceData.paid > 0 ? 'partial' : 'unpaid';
          }

          statements.push(statement);
        }
      }

      return statements;
    } catch (error) {
      console.error('Error getting supplier statements:', error);
      throw error;
    }
  });

  ipcMain.handle('record-supplier-payment', async (_, { supplierId, invoiceNo, credit, date, paymentMode, description }) => {
    try {
      // Create payment ledger entry (credit)
      const paymentEntry = {
        supplierId,
        invoiceNo,
        date: date || new Date().toISOString(),
        description: description || `Payment for invoice ${invoiceNo}`,
        credit: parseFloat(credit),
        debit: 0,
        paymentMode,
        type: 'payment',
        createdAt: new Date().toISOString()
      };

      // Insert the payment entry
      const newEntry = await database.purchaserLedgers.insert(paymentEntry);

      // Update supplier balance (credit reduces the balance)
      await database.suppliers.update(
        { _id: supplierId },
        { $inc: { balance: -paymentEntry.credit } },
        { returnUpdatedDocs: true }
      );

      return newEntry;
    } catch (error) {
      console.error('Error recording payment:', error);
      throw error;
    }
  });

  // Also add this handler to update supplier balance when ledger entries change
  ipcMain.handle('update-supplier-balance', async (_, { supplierId, amount }) => {
    try {
      const supplier = await database.suppliers.findOne({ _id: supplierId });
      if (!supplier) {
        throw new Error('Supplier not found');
      }

      //@ts-ignore
      const newBalance = (supplier.balance || 0) + amount;
      await database.suppliers.update(
        { _id: supplierId },
        { $set: { balance: newBalance } },
        { returnUpdatedDocs: true }
      );

      return true;
    } catch (error) {
      console.error('Error updating supplier balance:', error);
      throw error;
    }
  });

  // Get all payments for a customer
  ipcMain.handle('get-customer-payments', async (_, { customerId }) => {
    return await database.customers_payments.find({
      customerId,
      type: 'credit'
    });
  });

  ipcMain.handle('delete-payment-entry', async (_, paymentId) => {
    try {
        const paymentEntry = await database.purchaserLedgers.findOne({ _id: paymentId });
        if (!paymentEntry) throw new Error('Payment entry not found');

        // Update supplier balance (add back the payment amount)
        //@ts-ignore
        if (paymentEntry.supplierId) {
            await database.suppliers.update(//@ts-ignore
                { _id: paymentEntry.supplierId },//@ts-ignore
                { $inc: { balance: paymentEntry.credit || 0 } }
            );
        }

        // Delete the payment entry
        await database.purchaserLedgers.remove({ _id: paymentId }, {});

        return true;
    } catch (error) {
        console.error('Error deleting payment entry:', error);
        throw error;
    }
});

}
