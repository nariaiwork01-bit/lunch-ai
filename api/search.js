// api/search.js (HotPepper API Proxy)
const fetch = require('node-fetch');

module.exports = async (req, res) => {
    const { lat, lng, range, genre, lunch } = req.query;
    const apiKey = process.env.HOTPEPPER_API_KEY;

    // range index: 1:300m, 2:500m, 3:1000m, 4:2000m, 5:3000m
    const rangeMap = {
        "300": 1,
        "500": 2,
        "1000": 3,
        "2000": 4
    };
    const rangeIndex = rangeMap[range] || 3;

    console.log(`Search request: lat=${lat}, lng=${lng}, range=${range}, genre=${genre}, lunch=${lunch}`);

    if (!apiKey) {
        console.error('HOTPEPPER_API_KEY is not defined!');
        return res.status(500).json({ error: 'API Key missing' });
    }

    try {
        // HotPepper API URL building
        let url = `https://webservice.recruit.co.jp/hotpepper/gourmet/v1/?key=${apiKey}&lat=${lat}&lng=${lng}&range=${rangeIndex}&count=20&format=json`;

        if (genre) {
            url += `&genre=${genre}`;
        }

        if (lunch === '1') {
            url += `&lunch=1`;
        }

        console.log(`Fetching from HotPepper: ${url.replace(apiKey, 'HIDDEN')}`);

        const response = await fetch(url);
        const data = await response.json();

        if (data.results.error) {
            console.error('HotPepper API Error:', data.results.error);
            return res.status(500).json({ error: data.results.error[0].message });
        }

        res.status(200).json(data);
    } catch (error) {
        console.error('Fetch error:', error);
        res.status(500).json({ error: 'Failed to fetch from HotPepper' });
    }
};
