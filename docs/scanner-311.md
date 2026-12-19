# Scanner et dictée Android 3.0.11

## Changements vérifiés

La caméra directe est libérée avant l’ouverture de l’appareil photo externe et de la galerie. Si le système coupe la piste vidéo, la dernière photo est réaffichée et les commandes redeviennent accessibles. Une autorisation tardive après un changement de face ou un passage en arrière-plan ne rouvre pas la caméra.

Le poste et Android rejettent les adresses de réseau et de diffusion ainsi que les préfixes qui sortent du bloc privé. Une paire doit appartenir au même sous-réseau, avec un masque contigu de longueur maximale 30 et minimale 8 pour 10.x, 12 pour 172.16–31.x ou 16 pour 192.168.x. Le téléphone utilise le Wi-Fi et vérifie le certificat TLS du poste par son empreinte SHA-256 dans le QR. Ne scanner que le QR visible sur son propre poste.

Le module Capacitor `LogisVoice.listen()` demande le microphone au moment de la dictée. Il utilise le moteur local Android à partir d’Android 12, en français de France. Si le moteur ou le modèle français manque, l’utilisateur peut saisir sa demande au clavier. Seule l’option explicite `allowNetwork: true` autorise le moteur système qui peut transmettre du son en ligne. Le module renvoie le texte, ne conserve aucun enregistrement et libère le moteur après résultat, erreur, arrêt de l’activité, délai de 30 secondes ou `cancel()`. Le microphone et les caméras sont déclarés facultatifs.

## Résultats dans le cloud

| Vérification | Observation |
| --- | --- |
| `node --test scanner*.test.mjs` | 12 tests réussis, dont le transfert HTTPS sur une interface privée locale, le contrôle des droits, les deux faces, le refus de réutilisation et la révocation. |
| `scripts/test-scanner-camera.cjs` sous Chromium | Caméra synthétique, capture, interruption, libération avant le sélecteur externe et permission tardive vérifiées. |
| `scripts/test-scanner-browser.cjs`, `scripts/test-scanner-pairing-browser.cjs`, `scripts/test-qr-terminal-browser.cjs` sous Chromium | Les trois parcours passent avec des pièces fictives. QR décodés depuis les pixels, lecture OCR, expiration, annulation et transfert unique. Le pont Android est simulé dans le navigateur. |
| Gradle hors ligne, `:app:testDebugUnitTest :app:assembleDebug` | Compilation réussie. Cinq tests JVM de ScannerTarget réussis, dont empreinte DER, réseau et décodage ZXing d’un QR synthétique au format d’appairage. |
| APK `com.logisproafrica.app.test` | Version 3.0.11-test, API 23 à cible 35. Signature de test vérifiée par apksigner et 135 ressources web comparées lors du contrôle. |

## Validation matérielle restante

ADB n’a détecté aucun appareil. L’environnement Linux exécute le composant réseau du poste. Il ne reproduit ni le pare-feu de Windows ni le matériel Android. Aucune installation sur téléphone, capture optique, dictée réelle ou publication de production n’a été effectuée.

Pour la recette matérielle, utiliser uniquement des documents fictifs. Relier le téléphone et le poste Windows au même Wi-Fi privé sans Internet, afficher le QR, tester un refus puis un accord de caméra et photographier les deux faces. Vérifier l’unicité du transfert et le refus du QR après expiration. Tester ensuite la dictée en mode avion avec puis sans modèle français, le refus du microphone, la fermeture de la fenêtre et l’arrêt de la capture quand l’application passe en arrière-plan. Refaire le contrôle des ressources après toute nouvelle modification du dossier public.
