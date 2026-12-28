# Vanity Edit

A personal makeup journal with a sample collection, cosmetic barcode review, a wishlist, Project Pan, Look Studio, Makeup News and an indie directory.

**[Download the public project](https://github.com/andrewweber1033/vanity-edit-public/archive/refs/heads/main.zip)**

## Run the sample app

Install Node.js 24 and unzip the project. Open a terminal in the folder containing package.json and run:

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Visit the local URL printed in the terminal. Choose the sample collection to browse, or start an empty collection in your own browser. Review each match before saving it. Adding a wish or marking a purchase records a personal choice only.

## Privacy

This public edition uses fictional samples. Your edits are saved locally in the current browser profile. Use a separate profile on shared devices. A JSON export contains the images, journal and product details you saved. Keep personal exports outside the repository.

The public source provides no access to any private installation, account or server. Catalog requests go to public stores. Ingredient, shade and price suggestions need verification against the package. News and advisories depend on upstream availability. Check the official action and lot number separately.

## Verification

Run `npm test` after building to check the synthetic domain fixtures. Run `node live.js` separately for public adapter checks. The scanner operates only with the dedicated scan field in focus. Keep leading zeros in spreadsheet barcode columns by using text formatting.

## Dependencies

The build includes license texts at `/licenses.txt` for Papa Parse, ZXing and fflate. The public adapters use Shopify catalogs, Google News RSS, YouTube feeds, FDA and Health Canada resources and Open Beauty Facts. Third-party product names, editorial articles and artwork belong to their respective holders.
