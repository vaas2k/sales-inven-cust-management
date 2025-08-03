import React from 'react';

const ViewPrint = ({
  invoiceNumber,
  customerId,
  customerName,
  saleType,
  items,
  loadingCost,
  total,
  date,
  customerPrevBalance,
  customerNewBalance,
  close
}: any) => {

  if (!invoiceNumber || !saleType || !items || !total || !date) return null;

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
          className="relative w-[148mm] bg-white text-gray-800 font-sans  rounded-lg p-6"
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
            <h2 className="text-lg font-bold text-gray-900 mb-2">INVOICE</h2>

            <div className="flex justify-between text-sm">
              {/* Left Info */}
              <div className="space-y-1">
                <p><strong>Invoice #:</strong> {invoiceNumber}</p>
                <p><strong>Customer:</strong> {customerName}</p>
                <p><strong>Sale Type:</strong> {saleType === 'loan' ? 'Credit Sale' : 'Cash Sale'}</p>
              </div>

              {/* Right Info */}
              <div className="text-right space-y-1">
                <p><strong>Date:</strong> {new Date(date).toLocaleDateString()}</p>
                {/* <p><strong>Salesman:</strong> SELF</p> */}
              </div>
            </div>
          </div>


          {/* Items Table */}
          <table className="w-full text-xs border-collapse mb-4">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-300 px-2 py-1 text-left">PRODUCT NAME</th>
                <th className="border border-gray-300 px-2 py-1">RATE</th>
                <th className="border border-gray-300 px-2 py-1">QTY</th>
                <th className="border border-gray-300 px-2 py-1">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx} className={idx % 2 === 0 ? '' : 'bg-gray-50'}>
                  <td className="border border-gray-200 px-2 py-1">{item.name}</td>
                  <td className="border border-gray-200 px-2 py-1 text-center">{(item.rate).toFixed(0)}</td>
                  <td className="border border-gray-200 px-2 py-1 text-center">{item.qty}</td>
                  <td className="border border-gray-200 px-2 py-1 text-center font-medium">{item.amount.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals Section */}
          <div className="flex justify-between mt-6 text-sm">
            {/* Left: Customer Balances (only for loans) */}

            <div className="space-y-2 pr-4 w-[200px] ">
              {saleType === 'loan' &&
                <>
                  <div className="flex items-center justify-between text-green-700 text-[12px]">
                    <span >Previous Balance: </span>
                    <span>{customerPrevBalance}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-red-700 text-[12px]">
                    <span>New Balance: </span>
                    <span>{customerNewBalance}</span>
                  </div>
                </>
              }
            </div>
            <div className="w-1/2 pr-4" />

            {/* Right: Totals */}
            <div className="space-y-1 w-1/2 pl-4 text-right">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>{(total - loadingCost).toFixed(0)}</span>
              </div>
              <div className="flex justify-between">
                <span>Loading Charges:</span>
                <span>{loadingCost.toFixed(0)}</span>
              </div>
              <div className="flex justify-between font-bold text-blue-700 ">
                <span>NET TOTAL:</span>
                <span>{total.toFixed(0)}</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </>
  );
};

export default ViewPrint;
