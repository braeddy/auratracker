# AuraTracker per iPhone e Android

App nativa di AuraTracker (Expo SDK 58, Expo Router, TypeScript). Le regole del progetto stanno in `../CLAUDE.md`, `../docs/app-mobile.md` e `../STILE-AURA.md`; il codice comune con il server è in `../src/shared` (alias `@shared/*`).

```bash
npm install                 # la prima volta
LANG=en_US.UTF-8 npx expo run:ios   # compila con Xcode e installa nel simulatore
npx expo run:android        # lo stesso con l'emulatore di Android Studio
npx expo start              # solo Metro, quando l'app è già installata
npx tsc --noEmit            # controllo dei tipi
npx expo-doctor             # controllo di dipendenze e configurazione
```

L'app usa `https://auratracker.it`. Per il worker locale: `EXPO_PUBLIC_API_URL=http://localhost:5173 npx expo run:ios`. Niente Expo Go (l'app usa moduli nativi suoi) e mai i servizi cloud di Expo.
