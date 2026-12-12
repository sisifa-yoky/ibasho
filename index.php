<?php require __DIR__ . '/config.php'; ?>

<!doctype html>
<html lang="ja">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>いばしょ.</title>


    <!-- Leaflet map styles -->
    <link
        rel="stylesheet"
        href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    >


    <!-- Pixel font -->
    <link
        href="https://fonts.googleapis.com/css2?family=DotGothic16&display=swap"
        rel="stylesheet"
    >


    <!-- Main stylesheet -->
    <link
        rel="stylesheet"
        href="assets/style.css?v=<?= filemtime(__DIR__ . '/assets/style.css') ?>"
    >

</head>

<body>

    <!-- ========================================
         MAP & VISUAL EFFECTS
    ========================================= -->

    <div id="map"></div>
    <div id="dither"></div>
    <div id="grain"></div>


    <!-- ========================================
         HEADER & NAVIGATION
    ========================================= -->

    <header>

        <!-- Logo -->
        <b class="logo">
            いばしょ.
            <small>memories left in real places</small>
        </b>


        <!-- Place search -->
        <div id="sw">
            <input
                id="q"
                placeholder="search a place"
                autocomplete="off"
            >

            <div id="sres"></div>
        </div>


        <!-- Main controls -->
        <button id="add">＋ memory</button>
        <button id="lst">list</button>
        <button id="rnd">random</button>
        <button id="loc">locate</button>
        <button id="wld">world</button>
        <button id="mood">mood: auto</button>


        <!-- Owner information -->
        <span id="who"></span>
        <button id="auth">owner</button>

    </header>


    <!-- ========================================
         MEMORY LIST
    ========================================= -->

    <aside id="list" hidden></aside>


    <!-- ========================================
         PIXEL CAT & DIALOGUE
    ========================================= -->

    <div id="say">
        <canvas id="cat" width="12" height="11"></canvas>
        <p id="msg"></p>
    </div>


    <!-- ========================================
         NOTIFICATIONS & MODAL
    ========================================= -->

    <div id="toast"></div>
    <div id="modal" hidden></div>


    <!-- ========================================
         APPLICATION CONFIGURATION
    ========================================= -->

    <script>
        window.BOOT = {
            csrf: <?= json_encode($_SESSION['csrf']) ?>,
            owner: <?= json_encode(!empty($_SESSION['owner'])) ?>
        };
    </script>


    <!-- ========================================
         JAVASCRIPT
    ========================================= -->

    <!-- Leaflet -->
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

    <!-- Main application -->
    <script src="assets/app.js?v=<?= filemtime(__DIR__ . '/assets/app.js') ?>"></script>

</body>
</html>
