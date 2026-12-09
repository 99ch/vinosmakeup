# À faire

## Rendez-vous
- [ ] **Activer l'alerte e-mail** à chaque nouvelle demande (tout est prêt dans Supabase, aucun code à toucher) :
  1. créer un compte sur https://resend.com ;
  2. API Keys > Create API Key (permission « Sending access ») ;
  3. Supabase > SQL Editor, exécuter (la clé ne va jamais dans le dépôt) :
     ```sql
     insert into private.email_alert (apikey, recipient) values ('re_CLE_RESEND', 'adresse-du-compte-resend@exemple.com')
       on conflict (id) do update set apikey = excluded.apikey, recipient = excluded.recipient;
     ```
  4. faire une demande test sur le site et vérifier la réception.
- [ ] Vérifier le domaine `vinosmakeup.com` chez Resend pour envoyer vers `makeupvinos@gmail.com` ou plusieurs adresses (sinon seule l'adresse du compte Resend reçoit).
- [ ] Notifications dans le back-office quand la page admin est ouverte : notification du navigateur, son, compteur dans le titre de l'onglet.
- [ ] Alerte WhatsApp : CallMeBot est fermé aux nouveaux comptes (décembre 2026). Pistes : bot Telegram (gratuit), TextMeBot, ou WhatsApp Cloud API (Meta).

## Contenu
- [ ] Photos des sous-pages dans `images/pages/` : `services-cils`, `-sourcils`, `-ongles`, `-epilation`, `-maquillage`, `-corps` (`.webp`). `histoire-salon` est en place.
- [x] Photos de la galerie (39 photos) et page À propos du fondateur.
- [ ] Compléter la page À propos (année de création, parcours, nombre d'élèves formées) et décider pour la vidéo de vinosimg.
- [ ] Confirmer les horaires (« Lun – Sam, 09:00 – 19:00 », dimanche sur rendez-vous).
- [ ] Lien du menu qui pointe encore vers `#` (`contact.html`, `conditions-utilisation.html`).
