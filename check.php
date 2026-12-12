<?php

/* ============================================
   1. INITIAL SETUP
============================================ */

// Open this file once on Sakura.
// Read the results, then DELETE this file.

header('Content-Type: text/plain; charset=utf-8');


/* ============================================
   2. DATA DIRECTORY
============================================ */

$d = __DIR__ . '/data';


/* ============================================
   3. PHP VERSION
============================================ */

echo "PHP version: " . PHP_VERSION;
echo "  (need 7.3 or newer)\n";


/* ============================================
   4. REQUIRED PHP EXTENSIONS
============================================ */

foreach (
    ['mbstring', 'fileinfo', 'session'] as $e
) {

    echo "$e: " .
        (extension_loaded($e) ? 'OK' : 'MISSING') .
        "\n";

}


/* ============================================
   5. DATA FOLDER CHECK
============================================ */

echo "data folder exists: " .
    (is_dir($d) ? 'yes' : 'NO - upload the data folder') .
    "\n";


/* ============================================
   6. FOLDER PERMISSIONS
============================================ */

echo "data folder permission: " .
    (
        is_dir($d)
            ? substr(sprintf('%o', fileperms($d)), -4)
            : '-'
    ) .
    "\n";


/* ============================================
   7. WRITE PERMISSION CHECK
============================================ */

echo "data writable: " .
    (
        is_writable($d)
            ? 'YES'
            : 'NO  <- set data/ to 707 in FileZilla'
    ) .
    "\n";


/* ============================================
   8. TEST FILE CREATION
============================================ */

// Create a temporary test file.

$t = @file_put_contents(
    $d . '/test.txt',
    'x'
);

echo "test write: " .
    ($t ? 'OK' : 'FAILED') .
    "\n";


// Delete the temporary test file.

@unlink($d . '/test.txt');


/* ============================================
   9. FILE UPLOAD CONFIGURATION
============================================ */

echo "file_uploads: " .
    ini_get('file_uploads') .
    " | upload_max: " .
    ini_get('upload_max_filesize') .
    " | post_max: " .
    ini_get('post_max_size') .
    "\n";

