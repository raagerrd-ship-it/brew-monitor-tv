# Roadmap

- [x] Skilj tappat på fat från helt klart; 149 frontendtester och 16 lokala HTTP-teststeg gröna, mottagningen driftsatt.
- [x] Endast El Sueco Dorado v5 rättat till Tappad på fat; verkligt kort kontrollerat i dator- och TV-visning.
- [ ] Öl-assistentens Klar-besked: mottagningen här förbereds; avsändaren behöver ändras i det projektet.

- [x] Near-start events clamp to the left edge (5 minutes; pitch retains one-hour context for sparse snapshots). cc45b05 left the existing pitch-minus-one-hour cutoff unchanged. Real TV 1280×720 DPR 1.5 confirms Blå/Gul Jäst dots and slanted labels; 120 tests passed, build clean, no data writes or publishing.

- [x] Pitch-based prePitch and 1-based card age: 118 tests passed; real TV 1280×720 DPR 1.5 shows Gul day 5, Blå day 1 with rate and projection instead of waiting for yeast. Pi start shared by badge, stats and report. No data writes or publishing.

- [x] Restored original chart margins (top 20px) and full plot height; bottom-anchored −50° labels shift sideways with connectors, dots unchanged. All three real brews checked on 390px phone and 1280×720 DPR 1.5 TV including four-column (only brew-day mocked); 111 tests passed. No data writes or publishing.

- [x] Event pill follow-up: opaque topmost pills reserve 21px per row above the plot; guides connect to unchanged event positions. All three real brews verified on 390px phone and 1280×720 DPR 1.5 TV, including compact four-column (only brew-day mocked); 112 tests passed. No data writes or publishing.

- [x] Chart events: dashed guides and clamped horizontal top pills; all three named brews checked with real data on 390px phone and 1280×720 DPR 1.5 TV, including four-column layout (mocked brew-day only); 111 tests passed. No data writes or publishing.

- [x] B2: gemensam statpanel med tre lika stora värden och två fullbreda skalor; tillstånd, kompakt TV och Gravity-klick verifierade i 1280×720 DPR 1,5; tester utan publicering.

- [x] TV fyrkolumner: kompakt bryggdag med klarsammanfattning och hel punkttext; jäskort med hela titlar/värden och radbruten stegbanner. Exakt Whirlpool 9/10, 5/7 klara skärmdumpad i 1920×1080; hela värden och aktiv/sista punkt ryms. Trekolumnsläge verifierat med tidigare storlekar/detaljrader, 92 tester gröna. Ingen publicering eller dataskrivning.

- [x] Bryggdagskort: punktnamn radbryts upp till tre rader; KLAR/NU/VÄNTAR verifierade med 10 tester och simulerad TV/dator/mobil, inklusive övergång vid noll med befintlig timer. Ingen publicering.

- [x] ChillerCharts: graf B även i TV-sidoplatsen, större diagramtexter och jämna skalsteg; 81 tester gröna och mockad TV i 1920×1080 visar båda graferna utan klippta etiketter. Ingen publicering.

- [x] Glykolkylaren: nullable chart (0033), validerad mottagning och statiska grafer; hjälpfunktioner och mockad TV i 1280×720/1920×1080 verifierade, även kompakt, tom och avslutad kurva. Inga testrader eller publicering.

- [x] TV: diagrammens händelseetiketter står längst ner igen och staplas bara uppåt när de faktiskt skulle överlappa (x-avstånd < etikettbredd), i stället för de tidigare höjdlanes som lyfte långa etiketter mitt i diagrammet. Nytt test och uppdaterade etiketttester; ingen publicering.


- [x] TV: statusglöden runt jäskortens statusikon och skuggorna under Sonos låttitel/artist borttagna (onödiga/tunga på Chromecast). Endast TV-läge; dator/mobil oförändrade. Ingen publicering.

- [x] TV: inga skuggor under korten och tätare rad (12 px i stället för 24 px). Öl- och bryggdagskort tappar skuggan i TV-läge, övriga lägen behåller den; glidningarnas bredd/förskjutning följde med. Verifierat i 1920×1080: 621/622/621 px kort med 12 px mellanrum, bryggdagskortet landar exakt i fatölets plats och max 18 px per bildruta i toppfart; 64 tester och automatiskt bygge gröna. Ingen publicering.

- [x] TV: timer-footern glider ut utan att tonas (bara transform ut; toning kvar vid entré). Nytt test och 64 tester gröna, automatiskt bygge grönt. Ingen publicering.

- [x] Pi-profilbibliotek: service-role-lagring, pi-profiles POST/GET och oförändrad profilbegäran till Pi:n. Lokala HTTP-tester (10 kontroller) med testhemligheter gröna; inga produktionsrader, UI-ändringar eller publicering.

- [x] TV: färdiga öl (Klar/Completed) fyller till tre befintliga ölkort, aktiva först, och senaste ölet har alltid ett kort även när tre aktiva fyller. Låsta värden, oförändrade kort och senaste-öl-regeln verifierade i 1920×1080; 63 tester gröna. Ingen publicering eller dataskrivning.

- [x] TV-layout: avvikelseikoner och höjdförskjutna närliggande händelseetiketter. Befintlig korthöjd ger redan 8 px över/under, även mot timer, och lämnades därför oförändrad. Verifierat i 1280×720/1920×1080 med simulerade svar; 53 tester och automatiskt bygge gröna. Ingen dataskrivning eller publicering.

- [x] TV: engångsentré efter splash, Sonos-låtbyte, transform-staplar, relä-pop, steg/status-svep, mätpunktsping, nedtonade avstängda tankar och centrerat ensamt kort. 47 tester och automatiskt bygge gröna; mockade händelser och rörelselås verifierade i 1280×720 och 1920×1080. Ingen dataskrivning eller publicering.

- [x] Timer-footer: större huvudtid/titel, tomma rader dolda; testtimer, mäsk, paus och KLART verifierade i 1280×720 och 1920×1080 med mockade svar. 42 tester och automatiskt bygge gröna. Ingen publicering eller dataskrivning.

- [x] Rullande siffror: korrekt riktning för negativa tal, decimalförankrade sifferpositioner och enstegstak för långa hopp; testfall och tankrutor i TV-vyn verifierade. Ingen publicering.

- [x] Recharts kontrollerat: BrewChart har redan alla Line/Area-animationer avstängda, GravityStat/TempStat använder inte Recharts. Controller-diagrammens TV-avstängning provmätt med 2 ölkort, CPU ×6 och återställd utan visad förbättring; de ingår inte i kortens glidflöde. Inga dataskrivningar eller publicering.

- [x] Fasvakt (varaktighet + 1500 ms) för bryggdagens in/ut; båda når null utan transitionend i test och TV-vy med CPU ×6, 1/2 ölkort. 22 tester och automatiskt bygge gröna; sparade före/efter-mätningar sammanställda. Ingen publicering.

- [x] Mät bryggdagsglidning in/ut med 1/2 ölkort och CPU ×6: behåll förberett höjdbyte, sekventiella glidningar och fryst nedräkning; återställ skuggförsök och tillfälligt will-change efter fler långa bildrutor. 21 tester och automatiskt bygge gröna; förberedelsen har fortfarande långa bildrutor. Inga testrader eller publicering.

- [x] Bryggdagens TV-layout: toppjusterad lista, tydligt Nästa-fält, hela målgrader, 0/3 ölkort, korrekt footer och glesade tidslinjeetiketter. Verifierat i 1920×1080 med mockade svar och blockerade pushanrop; 19 tester och automatiskt bygge gröna. Tre ölkort ritas rent med bryggdagen på 1/3; långt tillsatsnamn förkortas fortfarande. Inga testrader eller publicering.

- [x] Bryggdag: TV larmar själv vid förfallna milstolpar, steg/Nästa på kortet, gemensam timer för kort och footer, KLART på kortet, "pågått" för steg utan tid. Verifierat i 1920×1080 TV-vy, ej publicerat.

- [x] Sonos-header: mät text efter bredd/fontändringar, rätta låtlängd och positionsstart. Fyra tester gröna; kort/lång text och riktigt låtbyte verifierade i 1920×1080 TV-vy, bygge grönt, ej publicerat.

- [x] TV-optimering enligt prioriteringslistan (live-ring som HTML, sidhuvudets mål-fel, diagramdata, omritningar, pollning, lättare siffror, småpunkter). Före/efter mätt i TV-vy.

- [x] Minska hack när rengöringskorten visas och döljs på TV: synka båda glidytorna och förenkla den rörliga ytan. In/ut verifierat i TV-vy utan sidfel; faktisk Chromecast återstår att känna av.

- [x] Klockan: ett steg per ändrad siffra, även 5→0 och 23→00; datavärden behåller remsan. Verifierat i förhandsvisningen.
- [x] Ta bort inställningen för den borttagna timerfunktionen. Kontrollera konfigurationen.

- [x] Verifiera paus, fortsätt och milstolpe var för sig vid ett faktiskt timerförlopp. Bekräftat av användaren 4 okt 2026 — alla fem tillfällen (start, paus, fortsätt, milstolpe, stopp) når TV:n via receive-timer.

- [x] Rullande siffror i sidhuvudets temperaturer, statkortens huvudvärden och klockans timmar/minuter; statkortens value-shimmer ersatt. Verifiera i förhandsvisningen.

- [x] Polera bryggdagskortet (TV) i befintligt upplägg — måltemp som chip uppe till höger, "x av y klart"-räknare, tydligare status (klar/nästa/kommande) med NÄSTA-märke. Bara befintlig data; ingen extra timer. Verifierat i förhandsvisningen, bygget grönt.
- [x] Större texter i bryggdagskortet utan större kort (TV 16:9): stegtitel text-5xl, Mål text-4xl, namn/mängd/tid text-3xl/4xl — kompenserat med tätare padding/gap. Verifierat i 1280x720 TV-vy, bygget grönt.
- [x] Minska hack när bryggdagskortet glider in/ut på Chromecast: animera bara förflyttning, täckande TV-bakgrund utan tunga skuggor/blur, pausa andra animationer under växlingen. Kontrollerat i 1280x720 TV-vy.
- [x] Sekventiell glidning: ölkorten glider klart först, sedan bryggdagskortet (och tvärtom vid stängning) så de inte tävlar om CPU på Chromecast.
- [x] Lugna Sonos-bakgrunden: en aktiv inställningsrad, ljushet 70, mättnad 0,8, inbakad vinjett och ny cache.
- [x] Omslagets accentfärg i Sonos-detaljer och kortkanter, synkron med bakgrundsbyte.
- [x] Pulserande live-punkt på aktiva bryggders SG- och temperaturkurvor.
- [x] Händelseprickar i diagrammen med vertikalt läst förklaringstext ovanför pricken, jäst/pitch inkluderad.
- [x] TV-kortet visar steg/delfas/framsteg rakt ur Pi:ns step_phases (kontrakt v26): nya fält step_name/step_count i brew_status, stegstatus var 60:e s, badge "Steg x/y · namn", aktiv fas label+villkor, en overlay för h/%, fallback oförändrad utan step_phases. Verifierad med Pi:ns riktiga fasdata i TV-vyn. Verifierad på skarp data 2026-10-12.
- [x] Kontrakt v27: klar-tid från Pi:ns condition.ends_at/remaining_h (UTC) i stället för egen uträkning, alltid svensk tid, dag med vid >1 dygn ("klart ons 08:10"). Verifierat i TV-vyn: "3,3 av 12 h · klart ca 20:09".

- [x] Rörelselås + glidning utan React för bryggdag/rengöring
- [x] Notis-avdubblering: blockera enbart exakt samma notis (typ+titel+text+tank), inget tidsfönster
- [x] Profilkedjan Brew Master → moln → Pi: profile_ask_at + profile_asks, säkra omsändningar, 500 vid databasfel, äldre bibliotek ignoreras (2026-10-18)
