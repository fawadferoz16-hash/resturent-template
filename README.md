# Hash Resturent Website

A static website for **Hash Resturent** (HTML, CSS, JS) with a desi + fast food menu and an add-to-cart feature.

## Features

- Food products displayed on the front page (menu grid)
- Desi food and fast food categories with menu filters
- Add-to-cart with quantity controls and item removal
- Cart drawer with live total and a demo "Place order" action
- Responsive layout (mobile-friendly navigation)
- Brown, silver, and pale lavender color theme

## Menu pricing (PKR)

Prices were set using common market/menu rates from local food delivery listings (e.g., foodpanda restaurant pages) as reference:

- Chicken Biryani: Rs. 350 (common single-plate range ~Rs. 270-450)
- Chicken Karahi (Half): Rs. 950 (common half-karahi range ~Rs. 800-1,300)
- Chicken Seekh Kabab (4 pcs): Rs. 480 (common range ~Rs. 420-700)
- Chicken Shawarma: Rs. 320 (common range ~Rs. 250-450)
- Chicken Tikka (Leg): Rs. 450 (common market/menu range)
- Zinger Burger: Rs. 450 (common range ~Rs. 350-550)
- Beef Burger: Rs. 550 (common market/menu range)
- Chicken Cheese Pizza (Small): Rs. 999 (common market/menu range)
- Club Sandwich: Rs. 650 (common market/menu range)
- Crispy Fries: Rs. 250 (common range ~Rs. 200-350)

> Note: Real menu prices vary by city/restaurant/portion size. Confirm and adjust before publishing.

## Getting started

- Open `index.html` directly in your browser, or
- Run a local static server from this folder:

  ```powershell
  python -m http.server 8000
  ```

  Then visit http://localhost:8000

## Project structure

- `index.html` - Page markup (menu products + cart panel)
- `styles.css` - Styles (brown/silver/pale lavender theme, responsive layout)
- `script.js` - Cart logic and UI interactions
- `assets/` - Images and other static assets

## Customize

- **Products:** Edit product cards in `index.html` (name, price, image, description). Each card uses `data-id`, `data-name`, `data-price`, and `data-category`.
- **Colors:** Update theme variables at the top of `styles.css` (`--base`, `--ink`, `--accent`, etc.).
- **Images:** Replace Unsplash image URLs with your own files in `assets/images/`.
