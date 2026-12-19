import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.zip.ZipFile;

// Run in source-file mode using the same JDK as Gradle.
// Compare bytes, including the nested offline OCR engine and language data.
class VerifyAndroidAssets {
    public static void main(String[] args) throws Exception {
        Path source = Path.of(args[0]);
        Path copied = Path.of(args[1]);
        String prefix = args.length == 3 && args[2].endsWith(".aab") ? "base/assets/public/" : "assets/public/";
        boolean configured = Files.isRegularFile(copied.resolve("mobile-api.js"));
        if (!configured && System.getenv("LOGIS_API_BASE") != null && !System.getenv("LOGIS_API_BASE").isBlank())
            throw new IllegalStateException("Configuration de l’API mobile absente");
        try (var archive = args.length == 3 ? new ZipFile(args[2]) : null;
             var stream = Files.walk(source)) {
            var files = stream.filter(Files::isRegularFile).map(source::relativize)
                .map(path -> path.toString().replace('\\', '/')).toList();
            if (!files.contains("index.html")) throw new IllegalStateException("Page d’accueil manquante");
            for (String name : files) {
                byte[] expected = Files.readAllBytes(source.resolve(name));
                if (configured && (name.equals("index.html") || name.equals("scanner.html"))) {
                    String html = new String(expected, StandardCharsets.UTF_8);
                    expected = html.replaceFirst("(?i)<head>", "<head><script src=\"/mobile-api.js\"></script>")
                        .getBytes(StandardCharsets.UTF_8);
                }
                if (!Arrays.equals(expected, Files.readAllBytes(copied.resolve(name))))
                    throw new IllegalStateException("Copie Capacitor incomplète ou périmée : " + name);
                if (archive != null) verify(archive, prefix + name, expected);
            }
            if (archive != null && configured)
                verify(archive, prefix + "mobile-api.js", Files.readAllBytes(copied.resolve("mobile-api.js")));
            System.out.println(files.size() + " ressources web vérifiées dans " +
                (archive == null ? "Capacitor" : archive.getName()));
        }
    }

    static void verify(ZipFile archive, String name, byte[] expected) throws Exception {
        var entry = archive.getEntry(name);
        if (entry == null || entry.getSize() != expected.length)
            throw new IllegalStateException("Ressource absente ou tronquée : " + name);
        try (var input = archive.getInputStream(entry)) {
            if (!Arrays.equals(input.readAllBytes(), expected))
                throw new IllegalStateException("Contenu différent dans le paquet : " + name);
        }
    }
}
