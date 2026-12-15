---
title: "Merchant Center 2026 spec update: new feed attributes"
description: "Google's 2026 Merchant Center product data update adds handling cutoff and minimum order value attributes. What they do and when to use them."
topic: "Shopping"
date: 2026-12-16
order: 105
---

Google's 2026 Merchant Center product data specification adds two attributes that many shops will want to fill in: a handling cutoff time and a minimum order value. The first sets a daily deadline for processing online orders. The second sets the minimum spend needed to buy and ship an order. Both are useful only if the values are accurate, so add them carefully and keep them up to date.

## Handling cutoff time

The handling cutoff time attribute, written as handling_cutoff_time, tells shoppers the daily deadline for processing an online order. It suits shops with same-day or next-day dispatch, where a time limit is part of the offer.

Set it only if you can meet it every day. A cutoff that you miss will make your product data inaccurate.

## Minimum order value

The minimum order value attribute, written as minimum_order_value, sets the least amount a customer must spend to buy and ship an order. It suits wholesalers, bulk sellers and stores with a free-shipping threshold. Enter the same figure that your checkout uses, and update it when the threshold changes.

## Check the specification before you change the feed

Google updates the specification once a year, and it lists the changes with examples. Read the current update, then test a small set of products before you roll the change across the whole feed. Compare the result in Merchant Center with your site, so the feed and the checkout tell the same story.

If your feed comes from a platform, check whether the platform supports the new attributes yet. Some tools need an update before they can send the values.

**Related reading:** [Google Shopping feed optimisation: a practical checklist](/learn/google-shopping-feed-optimisation/), [Google Shopping sale price rules and new badges](/learn/google-shopping-sale-price-rules/), [Merchant Center 500x500 image minimum: what to fix by 2027](/learn/merchant-center-500x500-image-minimum/).

## Frequently asked questions

### What is the handling cutoff time attribute for?

It sets a daily deadline for processing online orders. Use it only if you can keep that deadline every working day.

### What is the minimum order value attribute for?

It sets the minimum spend needed to purchase and ship an order. Use it for wholesale, bulk or threshold-based shipping offers.

### Do I have to add these attributes?

No. They are optional. Add them when they describe your business accurately, and leave them out when they do not.

### How do I know if they are working?

Check the feed diagnostics in Merchant Center after upload, and compare the values with what your checkout shows. Mismatches are the most common problem.

### Where do I find the full list of changes?

Google's annual Merchant Center product data specification update lists the new attributes and their rules. Read it before you change the feed.

A free Google Ads audit ([/#contact](/#contact)) lists the issues in your account, and the $100 account analysis ([/google-ads-audit/](/google-ads-audit/)) adds the solution for each one, delivered within 3 days.
