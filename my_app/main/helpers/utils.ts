import {app} from 'electron';
import path from 'path';
import fs from 'fs';

const exportToCSV = async (filename, data) => {
  const downloadsPath = app.getPath('downloads');
  const filePath = path.join(downloadsPath, filename);
  
  // Prepare CSV headers
  const headers = [
    'Date',
    'Invoice No.',
    'Description',
    'Debit (₹)',
    'Credit (₹)',
    'Balance (₹)'
  ].join(',');
  
  // Prepare CSV rows
  const rows = data.map(entry => {
    return [
      `"${new Date(entry.date).toLocaleDateString('en-IN')}"`,
      `"${entry.invoiceNo}"`,
      `"${entry.description}"`,
      entry.debit,
      entry.credit,
      entry.balance
    ].join(',');
  }).join('\n');
  
  const csvContent = `${headers}\n${rows}`;
  
  return new Promise((resolve, reject) => {
    fs.writeFile(filePath, csvContent, (err) => {
      if (err) reject(err);
      else resolve(filePath);
    });
  });
};

export default exportToCSV;