This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


# change 1

    in the sales and invoice workflow when we make a invoice for a customer and click the generate and print button it saves the current invoice in the backend and then clear out the whole state what i want to change at this flow is that after pressing the generate and print button it should save the invoice but the state of the current invoice should stay as it like the data we added should be same cuz we might do some changes to the current data like there might be a mistake or some un calc values so keep it as it is and add a button like next when we have already saved incase we might want to move on to next if there isnt any changes we want to do so just move onto the next invoice 
    in case we did some changes then clicking the generate print button would first delete the saved invoice for that invoice number and then save the new modified invoice to the same invoice number

# change 2
    
    in the inventory -> item activity we are showing the history of the items for how much sales we did related to that item when and how much we purchased it from some party like 
    if we sell it to some from core func its shows up as column in the item activity for that item similarly when we make a new purchase entry for that item it also get shown in that item activity so keeping that in context when we add new product like the first time it should also be shown in the item activty that a product is add with that much quantity....... and so on 
    and lastly make a new column which would show the differences of quantity like how much was before and after sale , purchase
    eg in sale it should show in minus that this much quantity is gone from the before and in purchase it should show that this much was added to the before

# change 3

    in the purchase ledger where we are saving the ledger data it also save the data and then clear the state so just like the workflow i explained in the change we also want to do the same modifcation to the purchase workflow as well     