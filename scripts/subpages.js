'use strict';

// Scripts des sous-pages : photos, galerie, réservation WhatsApp, formulaire de contact.
(function () {
  var WHATSAPP = 'https://wa.me/2290160208177';
  var EMAIL = 'makeupvinos@gmail.com';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function formatDate(value) {
    if (!value) return '';
    var parts = value.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function showSent(node, html) {
    node.innerHTML = html;
    node.classList.add('is-visible');
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // --- Emplacements photo : la photo apparaît dès que le fichier existe ---
  document.querySelectorAll('[data-photo]').forEach(function (box) {
    var img = new Image();
    img.onload = function () {
      img.alt = box.getAttribute('data-alt') || '';
      img.loading = 'lazy';
      box.textContent = '';
      box.appendChild(img);
    };
    img.src = box.getAttribute('data-photo');
  });

  // --- Galerie : les photos viennent de scripts/gallery-data.js ---
  var grid = document.getElementById('gallery-grid');
  if (grid) {
    var CATEGORIES = [
      ['makeup', 'Maquillage'],
      ['mariee', 'Mariées'],
      ['visage', 'Soins du visage'],
      ['formation', 'Formation'],
      ['cils', 'Cils'],
      ['sourcils', 'Sourcils'],
      ['ongles', 'Ongles'],
      ['epilation', 'Épilation'],
      ['maquillage', 'Maquillage durable'],
      ['corps', 'Soins du corps'],
      ['foulard', 'Attache de foulard']
    ];
    var labels = {};
    CATEGORIES.forEach(function (c) { labels[c[0]] = c[1]; });

    var items = Array.isArray(window.VM_GALLERY) ? window.VM_GALLERY.slice() : [];
    var preview = items.length === 0;
    if (preview) {
      var heights = [440, 300, 380, 320, 460, 300, 380, 340, 420];
      items = heights.map(function (h, i) {
        return { cat: CATEGORIES[i % CATEGORIES.length][0], title: 'Photo à ajouter', height: h };
      });
    }

    var tabs = document.getElementById('gallery-tabs');
    var tiles = [];
    var visible = [];
    var current = 0;

    var lightbox = document.getElementById('gallery-lightbox');
    var lbImg = lightbox.querySelector('img');
    var lbCap = lightbox.querySelector('figcaption');

    function show(index) {
      current = (index + visible.length) % visible.length;
      var item = visible[current];
      lbImg.src = item.src;
      lbImg.alt = item.title || '';
      lbCap.textContent = (item.title ? item.title + ' · ' : '') + (labels[item.cat] || '');
    }
    function open(item) {
      visible = items.filter(function (it) { return it.src && tiles[items.indexOf(it)] && !tiles[items.indexOf(it)].hidden; });
      show(visible.indexOf(item));
      lightbox.classList.add('is-open');
      document.body.style.overflow = 'hidden';
    }
    function close() {
      lightbox.classList.remove('is-open');
      document.body.style.overflow = '';
    }

    items.forEach(function (item) {
      var fig = el('figure', 'vm-tile');
      var media;
      if (item.src) {
        var btn = el('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Agrandir : ' + (item.title || labels[item.cat]));
        var img = new Image();
        img.src = item.src;
        img.alt = item.title || '';
        img.loading = 'lazy';
        btn.appendChild(img);
        btn.addEventListener('click', function () { open(item); });
        media = btn;
      } else {
        media = el('div', 'vm-media');
        media.style.height = item.height + 'px';
        media.appendChild(el('div', 'vm-ph', 'Photo à ajouter'));
      }
      fig.appendChild(media);
      var cap = el('figcaption');
      cap.appendChild(el('b', '', item.title || ''));
      cap.firstChild.style.fontWeight = '400';
      cap.appendChild(el('span', '', labels[item.cat] || ''));
      fig.appendChild(cap);
      grid.appendChild(fig);
      tiles.push(fig);
    });

    var used = {};
    items.forEach(function (it) { used[it.cat] = true; });
    var buttons = [];
    function addTab(key, label) {
      var b = el('button', '', label);
      b.type = 'button';
      b.addEventListener('click', function () {
        buttons.forEach(function (x) { x.classList.remove('is-on'); });
        b.classList.add('is-on');
        items.forEach(function (it, i) { tiles[i].hidden = key !== 'all' && it.cat !== key; });
      });
      tabs.appendChild(b);
      buttons.push(b);
      return b;
    }
    var all = addTab('all', 'Tous');
    all.classList.add('is-on');
    CATEGORIES.forEach(function (c) {
      if (used[c[0]]) addTab(c[0], c[1]);
    });

    var wanted = new URLSearchParams(window.location.search).get('cat');
    CATEGORIES.forEach(function (c, i) {
      if (c[0] === wanted && used[c[0]]) {
        buttons.filter(function (b) { return b.textContent === c[1]; }).forEach(function (b) { b.click(); });
      }
    });

    lightbox.querySelector('.is-close').addEventListener('click', close);
    lightbox.querySelector('.is-prev').addEventListener('click', function () { show(current - 1); });
    lightbox.querySelector('.is-next').addEventListener('click', function () { show(current + 1); });
    lightbox.addEventListener('click', function (e) { if (e.target === lightbox) close(); });
    document.addEventListener('keydown', function (e) {
      if (!lightbox.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
  }

  // --- Rendez-vous : la demande est enregistrée (Supabase), sinon elle part sur WhatsApp ---
  var booking = document.getElementById('booking-form');
  if (booking) {
    var SB = window.VM_SUPABASE && window.VM_SUPABASE.url ? window.VM_SUPABASE : null;
    var f = booking.elements;
    var sent = document.getElementById('booking-sent');
    var submit = booking.querySelector('button[type="submit"]');
    var blocked = [];

    function localDay(d) {
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function api(path, options) {
      options = options || {};
      options.headers = Object.assign({
        apikey: SB.key,
        Authorization: 'Bearer ' + SB.key,
        'Content-Type': 'application/json'
      }, options.headers);
      return fetch(SB.url.replace(/\/$/, '') + '/rest/v1/' + path, options).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res;
      });
    }

    // Grise les heures passées et les créneaux bloqués par le salon.
    function refreshTimes() {
      var day = f.date.value;
      var today = localDay(new Date());
      var now = new Date().getHours() + ':' + String(new Date().getMinutes()).padStart(2, '0');
      var wholeDay = blocked.some(function (b) { return b.day === day && !b.time; });
      Array.prototype.forEach.call(f.time.options, function (opt) {
        if (!opt.value) return;
        var off =
          wholeDay ||
          (day === today && opt.value.padStart(5, '0') <= now.padStart(5, '0')) ||
          blocked.some(function (b) { return b.day === day && b.time && b.time.slice(0, 5) === opt.value; });
        opt.disabled = off;
        if (off && f.time.value === opt.value) f.time.value = '';
      });
      var info = document.getElementById('booking-day-info');
      if (info) info.textContent = wholeDay ? 'Le salon est fermé ce jour-là, choisissez une autre date.' : '';
    }

    function whatsappLink() {
      var lines = [
        "Bonjour VINO'S MAKEUP, je souhaite prendre rendez-vous.",
        '',
        'Nom : ' + f.firstname.value.trim() + ' ' + f.lastname.value.trim(),
        'Téléphone : ' + f.phone.value.trim(),
        'Soin souhaité : ' + f.service.value,
        'Date : ' + formatDate(f.date.value),
        'Heure : ' + f.time.value
      ];
      if (f.message.value.trim()) lines.push('Message : ' + f.message.value.trim());
      return WHATSAPP + '?text=' + encodeURIComponent(lines.join('\n'));
    }

    function sendWhatsapp(link) {
      window.open(link, '_blank', 'noopener');
      showSent(
        sent,
        '<strong>Votre demande est prête dans WhatsApp.</strong> Envoyez le message pour qu’elle nous parvienne. ' +
          'Si WhatsApp ne s’est pas ouvert, <a href="' + link + '" target="_blank" rel="noopener">cliquez ici</a>.'
      );
    }

    f.date.min = localDay(new Date());
    var max = new Date();
    max.setDate(max.getDate() + 180);
    f.date.max = localDay(max);
    var dayInfo = el('p', 'vm-note');
    dayInfo.id = 'booking-day-info';
    f.date.parentNode.appendChild(dayInfo);
    f.date.addEventListener('change', refreshTimes);

    var wanted = new URLSearchParams(window.location.search).get('service');
    if (wanted) f.service.value = wanted;

    if (SB) {
      submit.textContent = 'Envoyer ma demande';
      api('blocked_slots?select=day,time&day=gte.' + localDay(new Date()))
        .then(function (res) { return res.json(); })
        .then(function (rows) { blocked = rows; refreshTimes(); })
        .catch(function () {});
    }

    booking.addEventListener('submit', function (e) {
      e.preventDefault();
      if (f.website && f.website.value) return; // champ piège anti-robots
      var link = whatsappLink();
      if (!SB) return sendWhatsapp(link);

      submit.disabled = true;
      submit.textContent = 'Envoi…';
      api('appointments', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          firstname: f.firstname.value.trim(),
          lastname: f.lastname.value.trim(),
          phone: f.phone.value.trim(),
          service: f.service.value,
          day: f.date.value,
          time: f.time.value,
          message: f.message.value.trim() || null
        })
      })
        .then(function () {
          booking.reset();
          refreshTimes();
          showSent(
            sent,
            '<strong>Votre demande est bien enregistrée et nous a été transmise.</strong> ' +
              'Nous vous confirmons le créneau sur WhatsApp ou par téléphone.'
          );
        })
        .catch(function () {
          // Créneau bloqué entre-temps ou service indisponible : on bascule sur WhatsApp.
          sendWhatsapp(link);
        })
        .then(function () {
          submit.disabled = false;
          submit.textContent = 'Envoyer ma demande';
        });
    });
  }

  // --- Contact : ouvre la messagerie avec le message rédigé ---
  var contact = document.getElementById('contact-form');
  if (contact) {
    contact.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = contact.elements;
      var body = [
        f.message.value.trim(),
        '',
        '— ' + f.name.value.trim(),
        f.email.value.trim(),
        f.phone.value.trim()
      ].join('\n');
      var link =
        'mailto:' + EMAIL +
        '?subject=' + encodeURIComponent(f.subject.value.trim()) +
        '&body=' + encodeURIComponent(body);
      window.location.href = link;
      showSent(
        document.getElementById('contact-sent'),
        '<strong>Votre messagerie s’ouvre avec le message prêt.</strong> Il ne reste qu’à l’envoyer. ' +
          'Vous pouvez aussi nous écrire sur <a href="' + WHATSAPP + '" target="_blank" rel="noopener">WhatsApp</a>.'
      );
    });
  }
})();
