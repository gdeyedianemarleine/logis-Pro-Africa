import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.HexFormat;
import java.util.Properties;

// A trusted certificate entry alone is not enough to sign an upgrade.
// Match Gradle's configuration precedence and never log secrets or aliases.
class VerifyAndroidKey {
    static class SigningError extends RuntimeException {
        SigningError(String message) { super(message); }
    }
    static String require(String value, String name) {
        if (value == null || value.isEmpty()) throw new SigningError("Paramètre absent : " + name);
        return value;
    }
    public static void main(String[] args) {
        try {
            Path root = Path.of(args[0]).toAbsolutePath().normalize();
            Path properties = root.resolve("mobile/android/keystore.properties");
            Properties config = new Properties();
            boolean local = Files.isRegularFile(properties);
            if (local) {
                if (System.getenv("ANDROID_KEYSTORE_PATH") != null)
                    throw new SigningError("Deux configurations de signature Android sont présentes.");
                try (InputStream in = Files.newInputStream(properties)) { config.load(in); }
            }
            String path = local ? config.getProperty("storeFile") : System.getenv("ANDROID_KEYSTORE_PATH");
            String storePass = local ? config.getProperty("storePassword") : System.getenv("ANDROID_KEYSTORE_PASS");
            String alias = local ? config.getProperty("keyAlias") : System.getenv("ANDROID_KEY_ALIAS");
            String keyPass = local ? config.getProperty("keyPassword") : System.getenv("ANDROID_KEY_PASS");
            Path file = root.resolve("mobile/android/app").resolve(require(path, "storeFile / ANDROID_KEYSTORE_PATH"));
            require(storePass, "storePassword / ANDROID_KEYSTORE_PASS");
            require(alias, "keyAlias / ANDROID_KEY_ALIAS");
            require(keyPass, "keyPassword / ANDROID_KEY_PASS");
            if (!Files.isRegularFile(file)) throw new SigningError("Magasin de signature Android introuvable.");
            KeyStore store = KeyStore.getInstance(file.toFile(), storePass.toCharArray());
            if (!store.entryInstanceOf(alias, KeyStore.PrivateKeyEntry.class))
                throw new SigningError("L’alias ne contient pas de clé privée Android.");
            X509Certificate cert = (X509Certificate) store.getCertificate(alias);
            cert.checkValidity();
            String actual = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()));
            if (!actual.equals(Files.readString(root.resolve("scripts/build_android_signer.sha256")).trim()))
                throw new SigningError("Signature incompatible avec l’APK public v3.0.0.");
            if (!(store.getKey(alias, keyPass.toCharArray()) instanceof PrivateKey))
                throw new SigningError("Clé de signature Android inaccessible.");
            System.out.println("Identité de signature Android v3.0.0 confirmée.");
        } catch (SigningError error) {
            System.err.println(error.getMessage());
            System.exit(1);
        } catch (Exception error) {
            System.err.println("Impossible de vérifier le magasin, le certificat ou les mots de passe Android.");
            System.exit(1);
        }
    }
}
