/* ============================================
   1. INITIAL SETUP & HELPER FUNCTIONS
============================================ */

const B = window.BOOT;
const $ = s => document.querySelector(s);

const el = (t, c, x) => {
    const e = document.createElement(t);

    if (c) e.className = c;
    if (x != null) e.textContent = x;

    return e;
};

const api = (a, body) =>
    fetch('api.php?a=' + a, body
        ? {
            method: 'POST',
            body,
            headers: { 'X-CSRF': B.csrf }
        }
        : {}
    )
    .then(r => r.text())
    .then(t => {
        try {
            return JSON.parse(t);
        } catch (e) {
            return {
                error: 'server said: ' + t.slice(0, 160)
            };
        }
    })
    .catch(() => ({
        error: 'cannot reach the server'
    }));

function toast(t) {
    const e = $('#toast');

    e.textContent = t;
    e.style.display = 'block';

    clearTimeout(toast.t);

    toast.t = setTimeout(() => {
        e.style.display = 'none';
    }, 3000);
}


/* ============================================
   2. PIXEL WORLD & COLOR PALETTES
============================================ */

/*
   Every map tile is shrunk to 64x64 pixels.

   Each pixel is sorted into:
   - Water
   - Land
   - Green
   - Built-up areas

   The map is repainted with a small color palette
   and Bayer dithering.

   Colors depend on the REAL local solar time
   at each longitude.

   This allows day, sunset and night to exist
   side by side on the same map.
*/

const PAL = {

    // w = water
    // l = land
    // g = green
    // b = built
    // t = town
    // m = tint

    day: {
        w: [111, 177, 186],
        l: [243, 232, 203],
        g: [160, 196, 140],
        b: [214, 196, 158],
        t: [190, 168, 128],
        m: [255, 248, 228]
    },

    dusk: {
        w: [128, 110, 170],
        l: [241, 196, 150],
        g: [190, 150, 118],
        b: [212, 150, 128],
        t: [240, 138, 84],
        m: [255, 186, 150]
    },

    night: {
        w: [34, 42, 102],
        l: [92, 92, 160],
        g: [74, 86, 140],
        b: [120, 104, 168],
        t: [255, 200, 110],
        m: [120, 130, 200]
    }

};


// Local time color transitions

const KF = [
    [0, 'night'],
    [5, 'night'],
    [7, 'dusk'],
    [9, 'day'],
    [16, 'day'],
    [18, 'dusk'],
    [20, 'dusk'],
    [22, 'night'],
    [24, 'night']
];


// Bayer dithering matrix

const BAY = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
];

let mode = 'auto';


/* ============================================
   3. COLOR CALCULATION
============================================ */

function palAt(h) {

    if (mode !== 'auto') {
        return PAL[mode];
    }

    let i = 0;

    while (KF[i + 1][0] < h) {
        i++;
    }

    const a = PAL[KF[i][1]];
    const b = PAL[KF[i + 1][1]];

    const t =
        (h - KF[i][0]) /
        (KF[i + 1][0] - KF[i][0]);

    const o = {};

    for (const k in a) {
        o[k] = a[k].map(
            (v, n) => v + (b[k][n] - v) * t
        );
    }

    return o;
}


/* ============================================
   4. PIXEL MAP TILE ENGINE
============================================ */

const Pixel = L.TileLayer.extend({

    createTile(c, done) {

        const n = 64;

        const cv = L.DomUtil.create('canvas', 'pxtile');
        const url = this.getTileUrl(c);

        cv.width = cv.height = n;

        const now = new Date();

        const utc =
            now.getUTCHours() +
            now.getUTCMinutes() / 60;

        const Z = 2 ** c.z;
        const cols = [];


        // Calculate the local color for each column

        for (let i = 0; i < n; i++) {

            cols.push(
                palAt(
                    (
                        (
                            utc +
                            (
                                (c.x + i / n) / Z * 360 - 180
                            ) / 15
                        ) % 24 + 24
                    ) % 24
                )
            );

        }


        // Paint the map tile

        const paint = img => {

            const o = cv.getContext('2d');

            let d = null;


            /* ------------------------------------
               PLAN A: Read and repaint pixels
            ------------------------------------ */

            try {

                const s = document.createElement('canvas');

                s.width = s.height = n;

                const sx = s.getContext(
                    '2d',
                    { willReadFrequently: true }
                );

                sx.imageSmoothingQuality = 'high';

                sx.drawImage(img, 0, 0, n, n);

                d = sx.getImageData(
                    0, 0, n, n
                ).data;

            } catch (e) {
                d = null;
            }


            /* ------------------------------------
               PLAN B: Fallback if pixel reading fails
            ------------------------------------ */

            if (!d) {

                o.imageSmoothingQuality = 'high';

                o.drawImage(img, 0, 0, n, n);

                o.globalCompositeOperation = 'multiply';

                for (let i = 0; i < n; i++) {

                    o.fillStyle =
                        'rgb(' + cols[i].m.map(Math.round) + ')';

                    o.fillRect(i, 0, 1, n);

                }

                return done(null, cv);
            }


            /* ------------------------------------
               RECOLOR PIXELS
            ------------------------------------ */

            const out = o.createImageData(n, n);

            for (let j = 0; j < n; j++) {

                for (let i = 0; i < n; i++) {

                    const k = (j * n + i) * 4;

                    const r = d[k];
                    const g = d[k + 1];
                    const b = d[k + 2];

                    const lum =
                        .3 * r +
                        .59 * g +
                        .11 * b;

                    const bay = BAY[j & 3][i & 3];

                    const P = cols[i];

                    let col;


                    // Identify the landscape type

                    if (b > r + 14 && b >= g - 4) {

                        col = P.w;

                    } else if (g > r + 5 && g > b + 8) {

                        col = P.g;

                    } else if (lum < 226 || r - b > 60) {

                        // Towns and roads: sparse tiny lights
                        col = bay < 5 ? P.t : P.b;

                    } else {

                        col = P.l;

                    }


                    // Apply dithering

                    const v = (bay - 7.5) * 1.6;

                    out.data[k] = col[0] + v;
                    out.data[k + 1] = col[1] + v;
                    out.data[k + 2] = col[2] + v;
                    out.data[k + 3] = 255;

                }

            }

            o.putImageData(out, 0, 0);

            done(null, cv);

        };


        /* ------------------------------------
           LOAD MAP IMAGE
        ------------------------------------ */

        const load = cors => {

            const im = new Image();

            if (cors) {
                im.crossOrigin = 'anonymous';
            }

            im.onload = () => paint(im);

            im.onerror = () => {

                if (cors) {
                    load(false);
                } else {
                    done('tile error', cv);
                }

            };

            im.src = url;

        };

        load(true);

        return cv;

    }

});


/* ============================================
   5. INITIALIZE LEAFLET MAP
============================================ */

const map = L.map('map', {

    minZoom: 2,
    zoomControl: false,
    attributionControl: false,
    worldCopyJump: true,
    zoomSnap: 0.5,
    wheelPxPerZoomLevel: 90

}).setView([26.2, 127.7], 5);


L.control.zoom({
    position: 'bottomright'
}).addTo(map);

L.control.attribution({
    prefix: false
}).addTo(map);


const tiles = new Pixel(
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    {
        maxZoom: 18,
        attribution: '© OpenStreetMap contributors'
    }
).addTo(map);


tiles.on('tileerror', () => {
    toast('map tiles not loading - check your internet');
});


/* ============================================
   6. MOOD / TIME SYSTEM
============================================ */

$('#mood').onclick = e => {

    const m = ['auto', 'day', 'dusk', 'night'];

    mode = m[(m.indexOf(mode) + 1) % 4];

    e.target.textContent = 'mood: ' + mode;

    tiles.redraw();

    say({

        auto: 'real local time, everywhere at once.',
        day: 'a golden afternoon.',
        dusk: 'that late-summer evening feeling.',
        night: 'quiet hours. the town lights are on.'

    }[mode]);

};


/* ============================================
   7. MEMORY SYSTEM
============================================ */

const layer = L.layerGroup().addTo(map);

const mk = {};

let owner = B.owner;
let mem = [];


/* --------------------------------------------
   MEMORY CARD
-------------------------------------------- */

function card(m) {

    const c = el('div', 'card');

    c.append(
        el('h3', '', m.title),
        el('p', 'pl', m.place)
    );

    if (m.photo) {

        const i = el('img');

        i.src = m.photo;
        i.alt = '';

        c.append(i);

    }

    c.append(
        el('p', '', m.description),
        el(
            'small',
            '',
            m.created +
            (m.visibility === 'private' ? ' · private' : '')
        )
    );

    return c;

}


/* --------------------------------------------
   MOVE TO MEMORY LOCATION
-------------------------------------------- */

function go(m) {

    map.flyTo(
        [m.lat, m.lng],
        Math.max(map.getZoom(), 12)
    );

    map.once('moveend', () => {
        mk[m.id] && mk[m.id].openPopup();
    });

}


/* --------------------------------------------
   LOAD MEMORIES FROM SERVER
-------------------------------------------- */

async function load() {

    const d = await api('list');

    layer.clearLayers();

    if (!Array.isArray(d)) {
        return toast(d.error || 'could not load memories');
    }

    mem = d;


    // Welcome message

    if (!load.seen) {

        load.seen = 1;

        setTimeout(() => {

            say(
                d.length
                    ? d.length + ' memories are glowing out there. go find one.'
                    : 'so quiet here... be the first to leave a memory.'
            );

        }, 700);

    }


    // Reset memory list

    const L2 = $('#list');

    L2.replaceChildren();


    if (!d.length) {

        L2.append(
            el(
                'div',
                '',
                'no memories yet. click the map to leave the first one'
            )
        );

    }


    // Create map markers and list entries

    d.forEach(m => {

        mk[m.id] = L.marker(
            [m.lat, m.lng],
            {
                icon: L.divIcon({

                    className: '',

                    html:
                        '<i class="pin ' +
                        m.visibility +
                        '"></i>',

                    iconSize: [16, 16]

                })
            }
        )
        .addTo(layer)
        .bindPopup(() => card(m));


        const r = el(
            'div',
            m.visibility === 'private' ? 'vp' : 'vu',
            m.title
        );

        r.append(
            el('small', '', m.place)
        );

        r.onclick = () => go(m);

        L2.append(r);

    });

}


/* ============================================
   8. MODAL SYSTEM
============================================ */

function modal(title, fields, onSubmit, okText) {

    const M = $('#modal');

    const f = el('form');
    const err = el('div', 'err');
    const row = el('div', 'row');

    const no = el('button', '', 'cancel');
    const ok = el('button', '', okText);


    // Cancel button

    no.type = 'button';

    no.onclick = () => {
        M.hidden = true;
    };


    // Add buttons and form contents

    row.append(no, ok);

    f.append(
        el('h2', '', title),
        ...fields,
        err,
        row
    );

    M.replaceChildren(f);

    M.hidden = false;


    // Form submission

    f.onsubmit = async e => {

        e.preventDefault();

        ok.disabled = true;

        const r = await onSubmit(new FormData(f));

        ok.disabled = false;

        if (r && r.error) {

            err.textContent = r.error;

        } else {

            M.hidden = true;

        }

    };

}


/* ============================================
   9. INPUT HELPER
============================================ */

const inp = (n, p, t = 'text', max) => {

    const i = el('input');

    i.name = n;
    i.placeholder = p;
    i.type = t;

    if (max) {
        i.maxLength = max;
    }

    return i;

};


/* ============================================
   10. IMAGE COMPRESSION
============================================ */

// iPhone photos can be huge.
// Shrink them to 1280px JPEG before uploading.

async function shrink(f) {

    try {

        const b = await createImageBitmap(f);

        const k = Math.min(
            1,
            1280 / Math.max(b.width, b.height)
        );

        const c = document.createElement('canvas');

        c.width = b.width * k;
        c.height = b.height * k;

        c.getContext('2d').drawImage(
            b,
            0,
            0,
            c.width,
            c.height
        );

        return await new Promise(r => {
            c.toBlob(r, 'image/jpeg', .82);
        });

    } catch (e) {

        return f;

    }

}


/* ============================================
   11. CREATE MEMORY FORM
============================================ */

function memoryForm(ll) {

    const d = el('textarea');

    d.name = 'description';
    d.placeholder = 'your memory';
    d.rows = 4;
    d.maxLength = 1000;
    d.required = true;


    // Photo upload

    const p = inp('photo', '', 'file');

    p.accept = 'image/jpeg,image/png,image/webp,image/heic';


    // Title and location

    const t = inp('title', 'title', 'text', 60);
    const pl = inp('place', 'place name', 'text', 60);

    t.required = true;


    const f = [t, pl, d, p];


    // Private memory option (owner only)

    if (owner) {

        const l = el('label', 'chk');

        const c = inp('visibility', '', 'checkbox');

        c.value = 'private';

        l.append(
            c,
            'keep this one private (violet lantern)'
        );

        f.push(l);

    }


    // Open memory form

    modal(
        'leave a memory',
        f,

        async fd => {

            fd.append('lat', ll.lat);
            fd.append('lng', ll.lng);


            // Compress uploaded photo

            const ph = fd.get('photo');

            if (ph && ph.size) {

                fd.set(
                    'photo',
                    await shrink(ph),
                    'photo.jpg'
                );

            }


            // Save memory

            const r = await api('add', fd);

            if (!r.error) {

                toast('memory saved');

                say('saved. it will glow right here, always.');

                load();

            }

            return r;

        },

        'save'
    );

}


/* ============================================
   12. ADD MEMORY TO MAP
============================================ */

// Clicking anywhere on the map offers
// the option to leave a memory there.

map.on('click', e => {

    const b = el(
        'button',
        '',
        '＋ leave a memory here'
    );

    const ll = e.latlng.wrap();

    b.onclick = () => {

        map.closePopup();

        memoryForm(ll);

    };

    L.popup({
        closeButton: false
    })
    .setLatLng(e.latlng)
    .setContent(b)
    .openOn(map);

});


/* --------------------------------------------
   ADD BUTTON
-------------------------------------------- */

$('#add').onclick = () => {

    toast('tip: you can also click anywhere on the map');

    memoryForm(map.getCenter().wrap());

};


/* ============================================
   13. MAP NAVIGATION
============================================ */


/* --------------------------------------------
   MEMORY LIST TOGGLE
-------------------------------------------- */

$('#lst').onclick = () => {

    const l = $('#list');

    l.hidden = !l.hidden;

    $('#lst').classList.toggle(
        'on',
        !l.hidden
    );

};


/* --------------------------------------------
   RANDOM MEMORY
-------------------------------------------- */

$('#rnd').onclick = () => {

    mem.length
        ? go(mem[Math.floor(Math.random() * mem.length)])
        : toast('no memories yet');

};


/* --------------------------------------------
   WORLD VIEW
-------------------------------------------- */

$('#wld').onclick = () => {
    map.flyTo([20, 0], 2);
};


/* --------------------------------------------
   CURRENT LOCATION
-------------------------------------------- */

$('#loc').onclick = () => {

    map.locate({
        setView: true,
        maxZoom: 13
    });

    toast('finding you...');

};

map.on('locationerror', () => {

    toast('location blocked - allow it in your browser');

});


/* ============================================
   14. LOCATION SEARCH
============================================ */

let st;

$('#q').oninput = e => {

    clearTimeout(st);

    const v = e.target.value.trim();
    const R = $('#sres');


    if (v.length < 3) {
        return R.replaceChildren();
    }


    // Delay search to avoid excessive requests

    st = setTimeout(async () => {

        try {

            const r = await (
                await fetch(
                    'https://nominatim.openstreetmap.org/search?format=json&limit=5&q=' +
                    encodeURIComponent(v)
                )
            ).json();


            // Display search results

            R.replaceChildren(

                ...r.map(x => {

                    const d = el(
                        'div',
                        '',
                        x.display_name
                    );

                    d.onclick = () => {

                        map.flyTo(
                            [x.lat, x.lon],
                            11
                        );

                        R.replaceChildren();

                        $('#q').value = '';

                    };

                    return d;

                })

            );

        } catch (e) {

            toast('search is offline');

        }

    }, 450);

};


/* ============================================
   15. OWNER MODE & AUTHENTICATION
============================================ */


/* --------------------------------------------
   UPDATE OWNER INTERFACE
-------------------------------------------- */

function ui() {

    $('#auth').textContent = owner ? 'logout' : 'owner';

    $('#who').textContent = owner
        ? 'owner mode · public + private'
        : '';

}


/* --------------------------------------------
   LOGIN / LOGOUT
-------------------------------------------- */

$('#auth').onclick = async () => {


    // Logout

    if (owner) {

        await api('logout', new FormData());

        owner = false;

        ui();

        load();

        return;

    }


    // Login form

    modal(

        'owner login',

        [
            inp('password', 'password', 'password')
        ],

        async fd => {

            const r = await api('login', fd);

            if (!r.error) {

                owner = true;

                ui();

                load();

                say('welcome back. your private memories glow violet.');

            }

            return r;

        },

        'login'

    );

};


/* ============================================
   16. INITIALIZE APPLICATION
============================================ */

ui();

load();


/* ============================================
   17. PIXEL CAT CHARACTER
============================================ */

// The little cat who lives in the corner.


const SPR = [

    'o..........o',
    'oo........oo',
    'opo......opo',
    'occoooooocco',
    'occcccccccco',
    'occeccccecco',
    'occeccccecco',
    'occpccnccpco',
    'occccmmcccco',
    'occoooooocco',
    '..oooooooo..'

];


const COL = {

    o: '#2a2540',
    c: '#f6e7c8',
    p: '#f2b880',
    e: '#2a2540',
    n: '#e58a8a',
    m: '#2a2540'

};


/* --------------------------------------------
   DRAW CAT
-------------------------------------------- */

function drawCat(blink) {

    const x = $('#cat').getContext('2d');

    x.clearRect(0, 0, 12, 11);

    SPR.forEach((r, j) => {

        [...r].forEach((ch, i) => {

            if (ch === '.') return;

            x.fillStyle =
                (blink && ch === 'e' && j === 5)
                    ? COL.c
                    : COL[ch];

            x.fillRect(i, j, 1, 1);

        });

    });

}


/* ============================================
   18. DIALOGUE & TYPEWRITER EFFECT
============================================ */

let tw;

function say(t) {

    clearInterval(tw);

    const m = $('#msg');

    m.textContent = '';

    let i = 0;

    tw = setInterval(() => {

        m.textContent = t.slice(0, ++i);

        if (i >= t.length) {
            clearInterval(tw);
        }

    }, 28);

}


/* ============================================
   19. CAT TIPS
============================================ */

const TIPS = [

    'click anywhere on the map to leave a memory.',

    'try the mood button. the world has a different time everywhere.',

    'press random to find a stranger\'s memory.',

    'every little lantern is a place someone belongs to.'

];


let ti = 0;

setInterval(() => {

    say(TIPS[ti++ % TIPS.length]);

}, 15000);


/* ============================================
   20. CAT ANIMATION
============================================ */

drawCat(0);

setInterval(() => {

    drawCat(1);

    setTimeout(() => {
        drawCat(0);
    }, 160);

}, 3400);
