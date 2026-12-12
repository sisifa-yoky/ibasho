<?php

/* ============================================
   1. INITIAL SETUP
============================================ */

// Keep PHP warnings out of JSON responses.

ob_start();

ini_set('display_errors', '0');

require __DIR__ . '/config.php';


/* ============================================
   2. MEMORY DATA STRUCTURE
============================================ */

const COLS = [
    'id',
    'title',
    'place',
    'description',
    'lat',
    'lng',
    'visibility',
    'photo',
    'created'
];


/* ============================================
   3. JSON RESPONSE HELPER
============================================ */

function out($d, $c = 200) {

    if (ob_get_length()) {
        ob_clean();
    }

    http_response_code($c);

    header('Content-Type: application/json; charset=utf-8');

    echo json_encode(
        $d,
        JSON_UNESCAPED_UNICODE
    );

    exit;

}


/* ============================================
   4. READ MEMORY DATABASE
============================================ */

function rows() {

    $r = [];

    if (!is_file(CSV)) {
        return $r;
    }

    $f = fopen(CSV, 'r');

    while (
        ($x = fgetcsv($f, 0, ',', '"', '\\')) !== false
    ) {

        if (count($x) == 9) {

            $r[] = array_combine(COLS, $x);

        }

    }

    fclose($f);

    return $r;

}


/* ============================================
   5. REQUEST & SESSION INFORMATION
============================================ */

$a = $_GET['a'] ?? '';

$owner = !empty($_SESSION['owner']);


/* ============================================
   6. CSRF SECURITY CHECK
============================================ */

// Validate POST requests using the session token.

if (
    $_SERVER['REQUEST_METHOD'] === 'POST' &&
    !hash_equals(
        $_SESSION['csrf'],
        $_SERVER['HTTP_X_CSRF'] ?? ''
    )
) {

    out([
        'error' => 'session expired - reload the page and try again'
    ], 403);

}


/* ============================================
   7. LIST MEMORIES
============================================ */

// Public visitors never receive private memory rows.
// Filtering happens on the server.

if ($a === 'list') {

    $o = [];

    foreach (rows() as $m) {

        if (
            $m['visibility'] !== 'public' &&
            !$owner
        ) {
            continue;
        }

        $m['photo'] = $m['photo']
            ? 'api.php?a=photo&id=' . $m['id']
            : '';

        $o[] = $m;

    }

    out($o);

}


/* ============================================
   8. SERVE MEMORY PHOTOS
============================================ */

// Photos are only streamed after the same
// public/private permission check.

if ($a === 'photo') {

    foreach (rows() as $m) {

        if (
            $m['id'] === ($_GET['id'] ?? '') &&
            $m['photo'] &&
            (
                $m['visibility'] === 'public' ||
                $owner
            )
        ) {

            $p = UP . basename($m['photo']);

            if (is_file($p)) {

                ob_clean();

                header(
                    'Content-Type: ' . mime_content_type($p)
                );

                header('Cache-Control: private');

                readfile($p);

                exit;

            }

        }

    }

    http_response_code(404);

    exit;

}


/* ============================================
   9. OWNER LOGIN
============================================ */

if ($a === 'login') {

    if (
        OWNER_HASH === '' ||
        !password_verify(
            $_POST['password'] ?? '',
            OWNER_HASH
        )
    ) {

        sleep(1);

        out([

            'error' => OWNER_HASH === ''
                ? 'no password set yet - see config.php'
                : 'wrong password'

        ], 401);

    }


    // Regenerate session ID after successful login.

    session_regenerate_id(true);

    $_SESSION['owner'] = true;

    out(['ok' => 1]);

}


/* ============================================
   10. OWNER LOGOUT
============================================ */

if ($a === 'logout') {

    unset($_SESSION['owner']);

    out(['ok' => 1]);

}


/* ============================================
   11. ADD NEW MEMORY
============================================ */

if ($a === 'add') {


    /* ----------------------------------------
       GET FORM DATA
    ---------------------------------------- */

    $t = trim($_POST['title'] ?? '');

    $pl = trim($_POST['place'] ?? '');

    $d = trim($_POST['description'] ?? '');

    $lat = (float)($_POST['lat'] ?? 999);

    $lng = (float)($_POST['lng'] ?? 999);

    $v = $_POST['visibility'] ?? 'public';


    // Normalize longitude so world copies
    // still save a valid coordinate.

    $lng = fmod($lng + 540, 360) - 180;


    /* ----------------------------------------
       VALIDATE MEMORY CONTENT
    ---------------------------------------- */

    if (
        $t === '' ||
        mb_strlen($t) > 60 ||
        mb_strlen($pl) > 60 ||
        $d === '' ||
        mb_strlen($d) > 1000
    ) {

        out([

            'error' =>
                'title and memory are required (title 60 chars, memory 1000 max)'

        ], 400);

    }


    /* ----------------------------------------
       VALIDATE LOCATION
    ---------------------------------------- */

    if ($lat < -90 || $lat > 90) {

        out([
            'error' => 'bad location'
        ], 400);

    }


    /* ----------------------------------------
       VALIDATE VISIBILITY
    ---------------------------------------- */

    if (
        !in_array($v, ['public', 'private'], true) ||
        ($v === 'private' && !$owner)
    ) {

        out([

            'error' =>
                'log in as owner to save private memories'

        ], 403);

    }


    /* ----------------------------------------
       PREPARE DATA DIRECTORY
    ---------------------------------------- */

    if (!is_dir(dirname(CSV))) {

        @mkdir(dirname(CSV), 0705, true);

    }

    if (!is_writable(dirname(CSV))) {

        @chmod(dirname(CSV), 0707);

    }

    if (
        is_file(CSV) &&
        !is_writable(CSV)
    ) {

        @chmod(CSV, 0606);

    }


    /* ----------------------------------------
       GENERATE MEMORY ID
    ---------------------------------------- */

    $id = bin2hex(random_bytes(8));

    $ph = '';


    /* ========================================
       12. PHOTO UPLOAD
    ======================================== */

    if (!empty($_FILES['photo']['tmp_name'])) {

        $f = $_FILES['photo'];


        // Only accept supported image formats.

        $ext = [

            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp'

        ][mime_content_type($f['tmp_name'])] ?? null;


        // Validate upload.

        if (
            $f['error'] ||
            !$ext ||
            $f['size'] > 3000000
        ) {

            out([

                'error' =>
                    'photo must be jpg/png/webp under 3MB'

            ], 400);

        }


        // Create upload directory if necessary.

        if (!is_dir(UP)) {

            @mkdir(UP, 0705, true);

        }


        // Generate photo filename.

        $ph = $id . '.' . $ext;


        // Save uploaded photo.

        if (
            !@move_uploaded_file(
                $f['tmp_name'],
                UP . $ph
            )
        ) {

            out([

                'error' =>
                    'cannot save photo - data/ folder needs write permission'

            ], 500);

        }

    }


    /* ========================================
       13. SAVE MEMORY TO CSV
    ======================================== */

    $h = @fopen(CSV, 'a');


    // Check if CSV can be written.

    if (!$h) {

        out([

            'error' =>
                'cannot write data/memories.csv - give the data folder write permission (707 on Sakura)'

        ], 500);

    }


    // Lock file while writing to prevent conflicts.

    flock($h, LOCK_EX);


    // Save memory information.

    fputcsv(

        $h,

        [

            $id,
            $t,
            $pl,
            $d,
            $lat,
            $lng,
            $v,
            $ph,
            date('Y-m-d H:i')

        ],

        ',',
        '"',
        '\\'

    );


    fclose($h);


    // Confirm successful save.

    out(['ok' => 1]);

}


/* ============================================
   14. UNKNOWN REQUEST
============================================ */

out([
    'error' => 'unknown'
], 404);

