// api/suggest.js (Gemini API Integration - Robust Version)
const fetch = require('node-fetch');

module.exports = async (req, res) => {
    const { shops, mood, recentVisits } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        console.error('GEMINI_API_KEY is not defined!');
        return res.status(500).json({ error: 'API Key missing' });
    }

    const prompt = `
あなたは優秀なランチコンシェルジュです。
以下の飲食店リスト（現在地周辺）の中から、ユーザーの「今日の気分」と「最近行った店」を考慮して、おすすめな店を【3件】選んでください。

【ユーザー情報】
・今日の気分: ${mood}
・最近行った店: ${recentVisits || 'なし'}

【飲食店リスト】
${JSON.stringify(shops.map(s => ({ name: s.name, genre: s.genre.name, catch: s.catch })), null, 2)}

【回答形式】
以下のJSON形式のみで回答してください。他の文章は含めないでください。
{
  "suggestions": [
    {
      "shop": { "name": "店名" },
      "comment": "なぜこの店を選んだかの短い推薦コメント（100文字以内）"
    },
    {
      "shop": { "name": "店名" },
      "comment": "なぜこの店を選んだかの短い推薦コメント"
    },
    {
      "shop": { "name": "店名" },"comment": "なぜこの店を選んだかの短い推薦コメント"
    }
  ]
}
`;

    // ユーザーのAPIキーで利用可能なモデルのリスト（優先順）
    const attempts = [
        { version: 'v1beta', model: 'gemini-2.0-flash', jsonMode: true },
        { version: 'v1beta', model: 'gemini-flash-latest', jsonMode: true },
        { version: 'v1beta', model: 'gemini-2.5-flash', jsonMode: true },
        { version: 'v1beta', model: 'gemini-pro-latest', jsonMode: true }
    ];

    let lastError = null;

    for (const attempt of attempts) {
        try {
            console.log(`Trying Gemini API: ${attempt.version}/${attempt.model} (JSON Mode: ${attempt.jsonMode})`);
            const url = `https://generativelanguage.googleapis.com/${attempt.version}/models/${attempt.model}:generateContent?key=${apiKey}`;

            const body = {
                contents: [{ parts: [{ text: prompt }] }]
            };

            if (attempt.jsonMode) {
                body.generationConfig = { responseMimeType: "application/json" };
            }

            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            const data = await response.json();

            if (data.error) {
                console.warn(`Attempt failed (${attempt.model}):`, data.error.message);
                lastError = data.error.message;
                continue;
            }

            if (!data.candidates || !data.candidates[0].content || !data.candidates[0].content.parts) {
                console.warn(`Unexpected response format from ${attempt.model}`);
                continue;
            }

            let text = data.candidates[0].content.parts[0].text;
            console.log(`Success with ${attempt.model}! Raw response:`, text);

            // JSONパースの試行
            try {
                const jsonText = text.replace(/```json/g, '').replace(/```/g, '').trim();
                const result = JSON.parse(jsonText);

                if (!result.suggestions || !Array.isArray(result.suggestions)) {
                    throw new Error('Invalid JSON structure: suggestions array missing');
                }

                // ショップデータの補完
                const finalSuggestions = result.suggestions.map(sug => {
                    const selectedShop = shops.find(s => s.name === sug.shop.name) || shops[0];
                    return {
                        ...sug,
                        shop: selectedShop
                    };
                });

                return res.status(200).json({ suggestions: finalSuggestions });
            } catch (e) {
                console.error('JSON Parse Error, retrying with next model...', e);
                lastError = 'JSON Parse Error';
                continue;
            }

        } catch (error) {
            console.error(`Request error with ${attempt.model}:`, error);
            lastError = error.message;
        }
    }

    res.status(500).json({ error: `全てのAIモデルでの提案に失敗しました。最新の状況: ${lastError}` });
};
