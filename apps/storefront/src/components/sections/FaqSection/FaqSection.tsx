import Script from 'next/script';

import { DEFAULT_DELIVERY_PRICING } from '@mercurjs/types';

import { faqJsonLd, type Faq } from '@/lib/helpers/structured-data';

export const DEFAULT_FAQS: Faq[] = [
  {
    question: 'Is Cash on Delivery (COD) available?',
    answer:
      'Yes. Cash on Delivery is available — you pay in cash when your order arrives at your door.'
  },
  {
    question: 'What is the delivery charge?',
    answer: `Delivery starts at ৳${DEFAULT_DELIVERY_PRICING.dhaka_base} inside Dhaka and ৳${DEFAULT_DELIVERY_PRICING.outside_dhaka_base} outside Dhaka. Final charges for heavier items are shown at checkout before you pay.`
  },
  {
    question: 'Can I return a product?',
    answer:
      'Yes. Most items can be returned within 30 days of delivery for a refund, subject to the conditions in our Return & Refund Policy.'
  },
  {
    question: 'How do I know the price before ordering?',
    answer:
      'The price shown on each product page is the full price you pay for the item, in Bangladeshi Taka (BDT). Delivery charges are shown separately at checkout.'
  },
  {
    question: 'Who sells the products on FashionPy?',
    answer:
      'FashionPy is a marketplace. Each product page shows the seller offering that item; your order is fulfilled by that seller and shipped to your address.'
  }
];

export const FaqSection = ({
  faqs = DEFAULT_FAQS,
  heading = 'Frequently asked questions',
  idPrefix = 'faq'
}: {
  faqs?: Faq[];
  heading?: string;
  idPrefix?: string;
}) => (
  <section aria-labelledby={`${idPrefix}-heading`} data-testid="faq-section" className="my-10">
    <Script
      id={`ld-${idPrefix}`}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faqs)) }}
    />
    <h2 id={`${idPrefix}-heading`} className="heading-lg uppercase">
      {heading}
    </h2>
    <div className="mt-5 divide-y divide-black/10 border-y border-black/10">
      {faqs.map(faq => (
        <details key={faq.question} className="group py-4">
          <summary className="cursor-pointer list-none text-base font-medium marker:hidden">
            {faq.question}
          </summary>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-secondary">{faq.answer}</p>
        </details>
      ))}
    </div>
  </section>
);
