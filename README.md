# EDI MEDIBRIDGE

The storefront in `index.html` supports customer accounts, a cart, and order requests. Customers open the My Orders popup to track request status. The footer lists the supplied contact email and phone. `admin.html` is a separate administrator sign-in page for product management, order review, and customer counts. Firebase settings are in `firebase.js`; Cloudinary upload settings are in `cloudinary.js`; the site branding images are `logo.jpeg` and `banner.jpeg`.

## Firebase setup

1. In Firebase Console, enable **Authentication > Email/Password** and **Google**, create a Firestore Database, and deploy `firestore.rules`.
2. Create the administrator account in Firebase Authentication (email/password or Google). Sign in at `admin.html`, then create a Firestore document in `admins` using that account's Authentication UID as the document ID, with `{ "enabled": true }`. Admin accounts are provisioned by the project owner; the public storefront does not grant admin access.
3. In Cloudinary, create an **unsigned upload preset** restricted to image uploads. Set your Cloudinary cloud name and preset name in `cloudinary.js`. The unsigned preset is visible in the browser, so restrict the preset to images, set a 5 MB maximum, and use a dedicated product-images folder. Never put your Cloudinary API secret in this project.
4. Serve this folder from a local web server or static host (ES modules do not work when opening HTML files directly from disk). Open `index.html` for the storefront. `admin.html` is a separate URL and is not linked from the storefront.

Products are publicly readable; the storefront caches the catalog in local storage for up to seven days and refreshes it from Firestore. Order submission always checks current product details online. Only enabled admins can publish, edit, and delete products, review or update order status, and view the customer table. Storefront sign-ins create or update a customer profile in `customers`; the admin Users tab counts these profiles and lists the latest 100. Existing accounts appear after their next storefront sign-in. Product images are uploaded to Cloudinary and their secure URLs are saved with Firestore product records. Deleting or replacing a product image does not remove its existing Cloudinary asset. Customers can create accounts with email/password or Google, place order requests, and view their own requests and progress status. Order requests are not payments or confirmed sales; staff must verify stock, pricing, delivery details, and prescription requirements before fulfillment.

## Product and order data

Prices are displayed in USD. Products contain name, category, description, price, stock quantity, prescription requirement, optional image, and creation time. Order requests contain product selections, customer email, delivery address, phone, subtotal, status, and whether prescription review is required. Add only accurate, approved product information and follow local rules for medicine sales. The catalog is informational and does not provide medical advice or prescription validation.
