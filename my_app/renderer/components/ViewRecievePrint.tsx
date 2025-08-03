import React from 'react';

interface PaymentReceiptProps {
  receiptNumber: string;
  customerName: string;
  amount: number;
  date: string;
  paymentMethod: string;
  previousBalance: number;
  newBalance: number;
  close: () => void;
}

const ViewRecievePrint = ({
  receiptNumber,
  customerName,
  amount,
  date,
  paymentMethod,
  previousBalance,
  newBalance,
  close
}: PaymentReceiptProps) => {
  if (!receiptNumber || !amount) return null;

  return (
    <>
      <style>
        {`
          @media print {
            body * {
              visibility: hidden;
            }
            #print-area, #print-area * {
              visibility: visible;
            }
            #print-area {
              position: absolute;
              top: 0;
              left: 0;
              width: 210mm;
              padding: 10mm;
              background: white;
              box-sizing: border-box;
              overflow: visible !important;
            }

            @page {
              size: A4 portrait;
              margin: 0;
            }

            table, tr, td, th {
              page-break-inside: avoid !important;
            }

            .no-print {
              display: none !important;
            }

            html, body {
              margin: 0;
              padding: 0;
            }
          }
        `}
      </style>

      <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex justify-center items-start px-4 pt-0 print:p-0">
        <div
          id="print-area"
          className="relative w-[148mm] bg-white text-gray-800 font-sans rounded-lg p-6"
        >
          {/* Close Button (hide on print) */}
          <button
            onClick={close}
            className="absolute top-4 right-4 text-gray-600 hover:text-red-600 transition-colors no-print"
          >
            ✕
          </button>

          {/* Header */}
          <div className="mb-4 pb-2 border-b border-gray-200">
            <h2 className="text-lg font-bold text-gray-900 mb-2">PAYMENT RECEIPT</h2>
            <div className="flex justify-between text-sm">
              <div className="space-y-1">
                <p><strong>Receipt #:</strong> {receiptNumber}</p>
                <p><strong>Customer:</strong> {customerName}</p>
              </div>
              <div className="text-right space-y-1">
                <p><strong>Date:</strong> {new Date(date).toLocaleDateString()}</p>
              </div>
            </div>
          </div>

          {/* Payment Details */}
          <table className="w-full text-xs border-collapse mb-4">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-300 px-2 py-1 text-left">DESCRIPTION</th>
                <th className="border border-gray-300 px-2 py-1">AMOUNT (Rs.)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-gray-200 px-2 py-1">Cash Payment Received</td>
                <td className="border border-gray-200 px-2 py-1 text-center font-medium">{amount.toFixed(2)}</td>
              </tr>
              <tr className="bg-gray-50">
                <td className="border border-gray-200 px-2 py-1">Payment Method</td>
                <td className="border border-gray-200 px-2 py-1 text-center">{paymentMethod.toUpperCase()}</td>
              </tr>
            </tbody>
          </table>

          {/* Balance Information */}


          <div className="flex justify-between mt-6 text-sm">
            <div className="space-y-2 w-1/2 pr-4">
              <div className="flex justify-between text-green-600">
                <span>Previous Balance:</span>
                <span>{Math.ceil(previousBalance)}</span>
              </div>
            <div className="flex justify-between font-bold text-blue-700">
              <span>AMOUNT RECEIVED:</span>
              <span>{Math.ceil(amount)}</span>
            </div>
              <div className="flex justify-between font-semibold text-red-600">
                <span>New Balance:</span>
                <span>{Math.ceil(newBalance)}</span>
              </div>
            </div>
          </div>

          {/* Signatures */}
          <div className="mt-8 pt-4 border-t border-gray-300">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="border-t border-gray-400 mt-6 pt-1 text-center text-sm">
                  Issued By ______
                </div>
              </div>
              <div>
                <div className="border-t border-gray-400 mt-6 pt-1 text-center text-sm">
                  Received By ______
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ViewRecievePrint;