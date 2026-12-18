export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const isDebug = req.query.debug === '1';
    if (!isDebug) {
        res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate');
    }

    const q = (req.query.q || '').trim();
    if (q.length < 2) {
        return res.status(200).json({ results: [] });
    }

    const appId = (process.env.UNTAPPD_ALGOLIA_APP_ID || '').trim();
    const apiKey = (process.env.UNTAPPD_ALGOLIA_API_KEY || '').trim();

    if (!appId || !apiKey) {
        return res.status(200).json({
            results: [],
            error: 'Не заданы ключи Algolia в настройках Vercel'
        });
    }

    const algoliaUrl = `https://${appId.toLowerCase()}-dsn.algolia.net/1/indexes/beer/query`;

    try {
        const response = await fetch(algoliaUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-algolia-application-id': appId,
                'x-algolia-api-key': apiKey,
                'Referer': 'https://untappd.com/',
                'Origin': 'https://untappd.com'
            },
            body: JSON.stringify({
                params: `query=${encodeURIComponent(q)}&hitsPerPage=10`
            })
        });

        const data = await response.json();

        if (!response.ok) {
            return res.status(200).json({
                results: [],
                error: data.message || `Ошибка Algolia (${response.status})`
            });
        }

        const hits = Array.isArray(data.hits) ? data.hits : [];
        const results = hits.map((h) => {
            const name = String(h.beer_name || h.name || '').trim();
            const brewery = String(h.brewery_name || h.brewery || '').trim();
            const style = String(h.type_name || h.beer_style || h.style || '').trim();
            const abv = h.beer_abv !== undefined && h.beer_abv !== null ? String(h.beer_abv) : '0';
            const ibu = h.beer_ibu !== undefined && h.beer_ibu !== null ? String(h.beer_ibu) : '0';

            let image = String(h.beer_label_hd || h.beer_label || '').trim();
            if (image && !/^https?:\/\//i.test(image)) {
                image = `https://assets.untappd.com/site/beer_logos/${image.replace(/^\/+/, '')}`;
            }

            return { name, brewery, style, abv, ibu, image };
        }).filter((item) => item.name);

        if (isDebug) {
            return res.status(200).json({
                status: response.status,
                hitsCount: hits.length,
                firstHit: hits[0] || null,
                mappedFirst: results[0] || null
            });
        }

        return res.status(200).json({ results });
    } catch (err) {
        return res.status(200).json({
            results: [],
            error: 'Не удалось связаться с поиском Untappd'
        });
    }
}
