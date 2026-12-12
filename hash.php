<?php // Run once, copy the hash into config.php, then delete this file.
if (!empty($_POST['p'])) { echo '<pre>' . htmlspecialchars(password_hash($_POST['p'], PASSWORD_DEFAULT)) . '</pre>'; }
?><form method="post"><input name="p" type="password" placeholder="owner password"><button>make hash</button></form>
