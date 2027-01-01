import { NextResponse } from 'next/server';
import { requireActiveSubscription, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { enforceAiBudgetGuard } from '@/lib/ai-budget-guard';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireActiveSubscription(req);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(req);
  if (!(await checkRateLimitDistributed(`ai-autofill:${user.email}:${ip}`, 15, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  const budgetErr = await enforceAiBudgetGuard({ feature: 'autofill', userEmail: user.email });
  if (budgetErr) return budgetErr;

  try {
    const { product } = await req.json();

    if (!product) {
      return NextResponse.json({ success: false, error: "Missing product description" }, { status: 400 });
    }

    const apiKeys = [
      process.env.GEMINI_API_KEY,
      process.env.GEMINI_API_KEY_1,
      process.env.GEMINI_API_KEY_2,
      process.env.GEMINI_API_KEY_3,
      process.env.GEMINI_API_KEY_4,
      process.env.GEMINI_API_KEY_5,
      process.env.GEMINI_API_KEY_6,
    ].filter(key => typeof key === 'string' && key.length > 20);

    const prompt = `
You are an expert Facebook Ads Manager in Cambodia.
Based on the following product or service description, generate an optimal Facebook Ads setup in strict JSON format.

Product Description: "${product}"

Provide:
1. campaignName: Catchy name (e.g. "[Product] Boost Campaign")
2. adsetName: Target audience summary (e.g. "Target 18-45 - Phnom Penh & Provinces")
3. adName: Short ad creative name (e.g. "Ad - [Product]")
4. ageMin: Realistic minimum age (between 18 and 30)
5. ageMax: Realistic maximum age (between 35 and 65)
6. gender: "ALL", "MEN", or "WOMEN"
7. targeting: 10 to 15 high-volume, relevant English Facebook detailed targeting keywords comma-separated (mix product-specific interests + buyer behavior/shopping interests, e.g. "Shoes, Men's fashion, Leather goods, Footwear, Sneakers, Online shopping, Engaged shoppers, Fashion accessories, Dress shoes, Streetwear")
8. placementType: "photo" or "video"

Return ONLY a JSON object:
{
  "campaignName": "string",
  "adsetName": "string",
  "adName": "string",
  "ageMin": 18,
  "ageMax": 45,
  "gender": "ALL",
  "targeting": "string",
  "placementType": "photo"
}
`;

    let jsonResult = null;
    const models = ['gemini-1.5-flash', 'gemini-2.0-flash'];

    if (apiKeys.length > 0) {
      apiKeyLoop: for (let i = 0; i < apiKeys.length; i++) {
        for (const model of models) {
          try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKeys[i]}`;
            const res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
            });

            if (!res.ok) continue;

            const data = await res.json();
            let textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
            textResponse = textResponse.replace(/```json/gi, '').replace(/```/g, '').trim();
            const firstBrace = textResponse.indexOf('{');
            const lastBrace = textResponse.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace !== -1) {
              textResponse = textResponse.substring(firstBrace, lastBrace + 1);
            }

            jsonResult = JSON.parse(textResponse);
            if (jsonResult && jsonResult.campaignName) {
              break apiKeyLoop;
            }
          } catch (err) {
            continue;
          }
        }
      }
    }

    // Smart Fallback ប្រសិនបើ API Key ជាប់ Limit (ផ្ដល់ 10–12 keywords ពាក់ព័ន្ធពិតៗ តាមប្រភេទផលិតផល)
    if (!jsonResult) {
      const trimmedProduct = product.slice(0, 30);
      const lower = product.toLowerCase();

      let fallbackTargeting =
        "Online shopping, Engaged shoppers, E-commerce, Retail, Consumer goods, Discounts and allowances, Shopping, Brand awareness, Lifestyle, Facebook Marketplace";
      let fallbackGender = "ALL";
      let fallbackAgeMin = 18;
      let fallbackAgeMax = 45;

      if (/ស្បែកជើង|shoe|footwear|sneaker|loafer|boot|sandal/.test(lower)) {
        if (/បុរស|men|male|gentleman/.test(lower)) {
          fallbackGender = "MEN";
          fallbackTargeting =
            "Shoes, Footwear, Sneakers, Leather, Leather goods, Men's fashion, Dress shoes, Streetwear, Fashion accessories, Online shopping, Engaged shoppers, Shopping and fashion";
        } else if (/នារី|ស្ត្រី|women|female|lady/.test(lower)) {
          fallbackGender = "WOMEN";
          fallbackTargeting =
            "Shoes, Footwear, Sneakers, High-heeled shoes, Sandals, Women's fashion, Fashion accessories, Boutique, Online shopping, Engaged shoppers, Shopping and fashion, Style";
        } else {
          fallbackTargeting =
            "Shoes, Footwear, Sneakers, Leather goods, Fashion, Dress shoes, Sandals, Streetwear, Fashion accessories, Online shopping, Engaged shoppers, Shopping and fashion";
        }
      } else if (/សម្លៀកបំពាក់|អាវ|ខោ|រ៉ូប|cloth|fashion|dress|shirt|jeans|apparel/.test(lower)) {
        fallbackTargeting =
          "Clothing, Fashion, Online shopping, Shopping and fashion, Apparel, Streetwear, Boutique, Fashion accessories, Engaged shoppers, Discounts and allowances, Style, Retail";
        if (/បុរស|men|male/.test(lower)) fallbackGender = "MEN";
        else if (/នារី|ស្ត្រី|women|female|រ៉ូប/.test(lower)) fallbackGender = "WOMEN";
      } else if (/កាបូប|bag|handbag|backpack|wallet|purse/.test(lower)) {
        fallbackTargeting =
          "Handbag, Bags, Fashion accessories, Leather goods, Luxury goods, Online shopping, Shopping and fashion, Style, Wallet, Travel bag, Engaged shoppers, Retail";
      } else if (/គ្រឿងសម្អាង|ស្បែក|ឡេ|ក្រែម|cosmetic|skincare|beauty|makeup|perfume|serum/.test(lower)) {
        fallbackTargeting =
          "Skin care, Cosmetics, Beauty, Makeup, Beauty salons, Fragrance, Personal care, Health and wellness, Online shopping, Engaged shoppers, Anti-aging, Facial";
        fallbackGender = "WOMEN";
      } else if (/ទូរស័ព្ទ|កុំព្យូទ័រ|iphone|samsung|phone|laptop|gadget|tech|earbud/.test(lower)) {
        fallbackTargeting =
          "Smartphones, Mobile phone, Consumer electronics, Technology, Gadgets, Apple, Android, Online shopping, Engaged shoppers, Mobile apps, E-commerce, Electronics";
      } else if (/ម្ហូប|អាហារ|កាហ្វេ|ភេសជ្ជៈ|នំ|food|cafe|coffee|restaurant|drink|tea|cake/.test(lower)) {
        fallbackTargeting =
          "Food and drink, Restaurants, Coffee, Fast food, Food delivery, Street food, Desserts, Cafes, Dining, Cooking, Hospitality, Local shopping";
        fallbackAgeMax = 55;
      } else if (/នាឡិកា|គ្រឿងអលង្ការ|watch|jewelry|gold|silver|ring|necklace/.test(lower)) {
        fallbackTargeting =
          "Watches, Jewelry, Luxury goods, Fashion accessories, Online shopping, Shopping and fashion, Men's fashion, Gift, Gold, Engaged shoppers, Retail, Lifestyle";
      }

      jsonResult = {
        campaignName: `Auto Boost - ${trimmedProduct}`,
        adsetName: `Targeting - ${trimmedProduct}`,
        adName: `Ad - ${trimmedProduct}`,
        ageMin: fallbackAgeMin,
        ageMax: fallbackAgeMax,
        gender: fallbackGender,
        targeting: fallbackTargeting,
        placementType: "photo"
      };
    }

    return NextResponse.json({ success: true, result: jsonResult });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || "Server Error" }, { status: 500 });
  }
}
