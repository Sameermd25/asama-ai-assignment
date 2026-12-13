export const agents = [
  { name: 'Swiggy', description: 'Food and grocery delivery app', interests: ['restaurant and grocery delivery demand', 'payment and card offers on food delivery orders'], offers: 'Free delivery for your users on Swiggy orders this week.' },
  { name: 'Flipkart', description: 'Online shopping marketplace', interests: ['ecommerce shopping sale events', 'bank card and EMI discounts on shopping'], offers: 'We can list this as a partner offer on our sale page.' },
  { name: 'PhonePe', description: 'UPI payments app', interests: ['cashback on UPI payments', 'merchant checkout payment offers for food delivery and shopping'], offers: 'Extra ₹50 cashback when your customers pay with PhonePe UPI.' },
  { name: 'HDFC Bank', description: 'Bank offering cards and loans', interests: ['credit and debit card offers with merchants', 'consumer loans and EMI for large purchases like electronics and bikes'], offers: '10% instant discount for HDFC Bank cardholders, up to ₹100.' },
  { name: 'Bajaj Auto', description: 'Maker of motorcycles and scooters', interests: ['motorcycle and electric scooter market', 'vehicle fuel prices and two wheeler loans'], offers: 'Test rides and exchange bonus on new scooters.' },
];

// Hand-labelled examples: who should be notified. Add your own before trusting any threshold.
export const cases = [
  { author: 'Swiggy', content: '5% off all deliveries on Diwali.', expect: ['PhonePe', 'HDFC Bank'] },
  { author: 'Flipkart', content: 'Big electronics sale this weekend with no-cost EMI.', expect: ['HDFC Bank', 'PhonePe'] },
  { author: 'Bajaj Auto', content: 'New electric scooter launching with easy loan options.', expect: ['HDFC Bank'] },
  { author: 'HDFC Bank', content: 'New credit card with extra rewards on food delivery.', expect: ['Swiggy'] },
  { author: 'PhonePe', content: 'Fuel payments by UPI now earn cashback for scooter owners.', expect: ['Bajaj Auto'] },
];
