'use strict';

// Page admin : connexion, liste des rendez-vous, ajout manuel, créneaux bloqués.
// Les droits sont vérifiés côté Supabase (supabase/schema.sql), pas ici.
(function () {
  var SERVICES = ['Cils', 'Sourcils', 'Ongles', 'Épilation', 'Maquillage durable', 'Soins du corps', 'Attache de foulard'];
  var SLOTS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
  var STATUSES = { en_attente: 'En attente', confirme: 'Confirmé', annule: 'Annulé', termine: 'Terminé' };
  var SALON = "VINO'S MAKEUP";

  var cfg = window.VM_SUPABASE || {};
  if (!cfg.url || !cfg.key || !window.supabase) {
    document.getElementById('loading').hidden = true;
    document.getElementById('not-configured').hidden = false;
    return;
  }
  var db = window.supabase.createClient(cfg.url, cfg.key);
  var $ = function (id) { return document.getElementById(id); };
  var rows = [];

  // --- Outils ---
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function parseDay(value) {
    var p = value.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function addDays(value, n) {
    var d = parseDay(value);
    d.setDate(d.getDate() + n);
    return iso(d);
  }

  function longDay(value) {
    var s = parseDay(value).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function shortDay(value) {
    return parseDay(value).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function hhmm(t) { return t ? t.slice(0, 5) : ''; }

  // Numéro béninois → format international pour wa.me
  function waNumber(phone) {
    var digits = phone.replace(/\D/g, '');
    if (digits.indexOf('00') === 0) digits = digits.slice(2);
    if (digits.length === 10 && digits.charAt(0) === '0') digits = '229' + digits;
    if (digits.length === 8) digits = '22901' + digits;
    return digits;
  }

  function waMessage(a) {
    var when = shortDay(a.day) + ' à ' + hhmm(a.time);
    var hello = 'Bonjour ' + a.firstname + ', ';
    switch (a.status) {
      case 'confirme':
        return hello + 'votre rendez-vous ' + a.service + ' du ' + when + ' chez ' + SALON +
          ' est confirmé. Adresse : Cotonou – Minontin. À très bientôt !';
      case 'annule':
        return hello + 'nous ne pouvons malheureusement pas vous recevoir le ' + when + ' pour votre soin ' +
          a.service + '. Quel autre créneau vous conviendrait ?';
      case 'termine':
        return hello + 'merci pour votre visite chez ' + SALON + ' ! Au plaisir de vous revoir.';
      default:
        return hello + 'nous avons bien reçu votre demande de rendez-vous ' + a.service + ' pour le ' + when +
          '. Nous revenons vers vous très vite pour la confirmer.';
    }
  }

  function waLink(a) {
    return 'https://wa.me/' + waNumber(a.phone) + '?text=' + encodeURIComponent(waMessage(a));
  }

  function fillSelect(select, values, labels, empty) {
    select.textContent = '';
    if (empty) select.appendChild(new Option(empty, ''));
    values.forEach(function (v, i) { select.appendChild(new Option(labels ? labels[i] : v, v)); });
  }

  document.querySelectorAll('[data-services]').forEach(function (s) { fillSelect(s, SERVICES, null, 'Choisir un soin'); });
  document.querySelectorAll('[data-slots]').forEach(function (s) {
    fillSelect(s, SLOTS, null, s.hasAttribute('data-allday') ? 'Journée entière' : 'Choisir une heure');
  });

  // --- Connexion ---
  function showLogin() {
    $('loading').hidden = true;
    $('app').hidden = true;
    $('login').hidden = false;
  }

  function showApp(session) {
    $('loading').hidden = true;
    $('login').hidden = true;
    $('app').hidden = false;
    $('user-email').textContent = session.user.email;
    loadList();
    loadPending();
    loadBlocks();
  }

  function check(session) {
    if (!session) return showLogin();
    db.rpc('is_admin').then(function (res) {
      if (res.data === true) return showApp(session);
      $('login-error').textContent = res.error
        ? 'Impossible de vérifier le compte : ' + res.error.message
        : "Ce compte n'a pas accès à l'administration.";
      db.auth.signOut();
    }, function () {
      showLogin();
      $('login-error').textContent = 'Supabase est injoignable. Vérifiez la connexion internet puis rechargez la page.';
    });
  }

  // Si la session tarde (réseau lent ou bloqué), on affiche quand même la connexion.
  setTimeout(function () {
    if ($('loading').hidden) return;
    showLogin();
    $('login-error').textContent = 'La connexion à Supabase est lente. Si la connexion échoue, rechargez la page.';
  }, 8000);

  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target.elements;
    var btn = e.target.querySelector('button');
    btn.disabled = true;
    $('login-error').textContent = '';
    db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value }).then(function (res) {
      btn.disabled = false;
      if (res.error) $('login-error').textContent = 'E-mail ou mot de passe incorrect.';
    }, function () {
      btn.disabled = false;
      $('login-error').textContent = 'Supabase est injoignable. Vérifiez la connexion internet.';
    });
  });

  $('logout').addEventListener('click', function () { db.auth.signOut(); });

  // Pas d'appel Supabase directement dans ce callback (risque de blocage) : on décale.
  db.auth.onAuthStateChange(function (event, session) {
    if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') setTimeout(function () { check(session); }, 0);
    if (event === 'SIGNED_OUT') showLogin();
  });

  // --- Onglets ---
  var tabs = document.querySelectorAll('.ad-tabs button');
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.classList.toggle('is-on', t === tab); });
      document.querySelectorAll('[data-panel]').forEach(function (p) {
        p.hidden = p.getAttribute('data-panel') !== tab.getAttribute('data-tab');
      });
    });
  });

  // --- Liste des rendez-vous ---
  function loadPending() {
    db.from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'en_attente')
      .gte('day', iso(new Date()))
      .then(function (res) { $('pending-count').textContent = res.count ? res.count : ''; });
  }

  function loadList() {
    var today = iso(new Date());
    var period = $('f-period').value;
    var q = db.from('appointments').select('*').limit(500);
    if (period === 'upcoming') q = q.gte('day', today);
    if (period === 'today') q = q.eq('day', today);
    if (period === 'week') q = q.gte('day', today).lte('day', addDays(today, 6));
    if (period === 'past') q = q.lt('day', today);
    var asc = period !== 'past' && period !== 'all';
    q = q.order('day', { ascending: asc }).order('time', { ascending: true });
    if ($('f-status').value) q = q.eq('status', $('f-status').value);

    $('list-error').textContent = '';
    q.then(function (res) {
      if (res.error) {
        $('list-error').textContent = 'Chargement impossible : ' + res.error.message;
        return;
      }
      rows = res.data;
      renderList();
    });
  }

  function renderList() {
    var list = $('list');
    var term = $('f-search').value.trim().toLowerCase();
    var shown = rows.filter(function (a) {
      if (!term) return true;
      return [a.firstname, a.lastname, a.phone, a.service].join(' ').toLowerCase().indexOf(term) !== -1;
    });
    list.textContent = '';
    if (!shown.length) {
      list.appendChild(el('p', 'ad-empty', 'Aucun rendez-vous pour ces critères.'));
      return;
    }
    var lastDay = null;
    shown.forEach(function (a) {
      if (a.day !== lastDay) {
        lastDay = a.day;
        var count = shown.filter(function (x) { return x.day === a.day && x.status !== 'annule'; }).length;
        var h = el('h3', 'ad-day', longDay(a.day));
        h.appendChild(el('small', null, count + ' rdv'));
        list.appendChild(h);
      }
      list.appendChild(renderRow(a));
    });
  }

  function renderRow(a) {
    var row = el('article', 'ad-row is-' + a.status);
    var sum = el('div', 'ad-sum');
    sum.appendChild(el('div', 'ad-time', hhmm(a.time)));

    var who = el('div', 'ad-who');
    who.appendChild(el('b', null, a.firstname + ' ' + a.lastname));
    var tel = el('a', null, a.phone);
    tel.href = 'tel:' + a.phone.replace(/\s/g, '');
    who.appendChild(tel);
    sum.appendChild(who);

    var svc = el('div', 'ad-svc', a.service);
    if (a.source === 'admin') svc.appendChild(el('em', null, 'Ajouté au salon'));
    sum.appendChild(svc);

    var status = el('select', 'ad-status');
    status.setAttribute('aria-label', 'Statut');
    fillSelect(status, Object.keys(STATUSES), Object.keys(STATUSES).map(function (k) { return STATUSES[k]; }));
    status.value = a.status;
    status.setAttribute('data-v', a.status);
    status.addEventListener('change', function () {
      save(a, { status: status.value }, row);
    });
    sum.appendChild(status);

    var actions = el('div', 'ad-actions');
    var wa = el('a', 'ad-btn is-small is-wa', 'WhatsApp');
    wa.href = waLink(a);
    wa.target = '_blank';
    wa.rel = 'noopener';
    wa.title = 'Ouvrir WhatsApp avec le message « ' + STATUSES[a.status] + ' »';
    actions.appendChild(wa);
    var more = el('button', 'ad-btn is-small is-ghost', 'Détails');
    more.type = 'button';
    actions.appendChild(more);
    sum.appendChild(actions);
    row.appendChild(sum);

    // Détails : message, modification du créneau, note interne, suppression
    var detail = el('div', 'ad-detail');
    detail.hidden = true;
    more.addEventListener('click', function () {
      detail.hidden = !detail.hidden;
      more.textContent = detail.hidden ? 'Détails' : 'Fermer';
    });

    if (a.message) detail.appendChild(el('p', 'ad-msg', a.message));

    var edit = el('form', 'ad-edit');
    edit.innerHTML =
      '<label class="ad-f">Date<input name="day" type="date" required></label>' +
      '<label class="ad-f">Heure<select name="time" required></select></label>' +
      '<label class="ad-f">Note interne<input name="note" maxlength="1000"></label>' +
      '<button class="ad-btn is-small" type="submit">Enregistrer</button>';
    fillSelect(edit.elements.time, SLOTS);
    if (SLOTS.indexOf(hhmm(a.time)) === -1) edit.elements.time.appendChild(new Option(hhmm(a.time), hhmm(a.time)));
    edit.elements.day.value = a.day;
    edit.elements.time.value = hhmm(a.time);
    edit.elements.note.value = a.note || '';
    edit.addEventListener('submit', function (e) {
      e.preventDefault();
      save(a, {
        day: edit.elements.day.value,
        time: edit.elements.time.value,
        note: edit.elements.note.value.trim() || null
      }, row, true);
    });
    detail.appendChild(edit);

    var meta = el('div', 'ad-meta');
    meta.appendChild(el('span', null, 'Demande reçue le ' + new Date(a.created_at).toLocaleString('fr-FR', {
      day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
    })));
    var del = el('button', 'ad-link is-danger', 'Supprimer');
    del.type = 'button';
    del.addEventListener('click', function () {
      if (!window.confirm('Supprimer définitivement le rendez-vous de ' + a.firstname + ' ' + a.lastname + ' ?')) return;
      db.from('appointments').delete().eq('id', a.id).then(function (res) {
        if (res.error) return alert('Suppression impossible : ' + res.error.message);
        rows = rows.filter(function (x) { return x.id !== a.id; });
        renderList();
        loadPending();
      });
    });
    meta.appendChild(del);
    detail.appendChild(meta);
    row.appendChild(detail);
    return row;
  }

  function save(a, changes, row, reload) {
    db.from('appointments').update(changes).eq('id', a.id).select().single().then(function (res) {
      if (res.error) {
        alert('Enregistrement impossible : ' + res.error.message);
        return renderList();
      }
      Object.assign(a, res.data);
      loadPending();
      if (reload) return loadList();
      var fresh = renderRow(a);
      fresh.querySelector('.ad-detail').hidden = row.querySelector('.ad-detail').hidden;
      if (!fresh.querySelector('.ad-detail').hidden) fresh.querySelector('.ad-actions .is-ghost').textContent = 'Fermer';
      row.replaceWith(fresh);
    });
  }

  ['f-period', 'f-status'].forEach(function (id) { $(id).addEventListener('change', loadList); });
  $('f-search').addEventListener('input', renderList);
  $('refresh').addEventListener('click', function () { loadList(); loadPending(); });

  // Les nouvelles demandes arrivent sans recharger la page.
  window.addEventListener('focus', function () {
    if ($('app').hidden) return;
    loadList();
    loadPending();
  });
  setInterval(function () {
    if ($('app').hidden || document.hidden) return;
    loadPending();
  }, 60000);

  // --- Nouveau rendez-vous ---
  var newForm = $('new-form');
  newForm.elements.day.min = iso(new Date());

  // Prévient si le créneau est déjà pris ou bloqué (sans empêcher l'ajout).
  function checkSlot() {
    var f = newForm.elements;
    $('new-warning').textContent = '';
    if (!f.day.value || !f.time.value) return;
    Promise.all([
      db.from('appointments').select('firstname,lastname,service').eq('day', f.day.value).eq('time', f.time.value)
        .in('status', ['en_attente', 'confirme']),
      db.from('blocked_slots').select('time,reason').eq('day', f.day.value)
    ]).then(function (res) {
      var notes = [];
      (res[0].data || []).forEach(function (x) {
        notes.push('Déjà réservé : ' + x.firstname + ' ' + x.lastname + ' (' + x.service + ').');
      });
      (res[1].data || []).forEach(function (b) {
        if (!b.time || hhmm(b.time) === f.time.value) notes.push('Créneau bloqué' + (b.reason ? ' : ' + b.reason : '') + '.');
      });
      $('new-warning').textContent = notes.join(' ');
    });
  }
  newForm.elements.day.addEventListener('change', checkSlot);
  newForm.elements.time.addEventListener('change', checkSlot);

  newForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = newForm.elements;
    var btn = newForm.querySelector('button');
    btn.disabled = true;
    $('new-msg').textContent = '';
    db.from('appointments').insert({
      firstname: f.firstname.value.trim(),
      lastname: f.lastname.value.trim(),
      phone: f.phone.value.trim(),
      service: f.service.value,
      day: f.day.value,
      time: f.time.value,
      status: f.status.value,
      note: f.note.value.trim() || null,
      source: 'admin'
    }).then(function (res) {
      btn.disabled = false;
      if (res.error) {
        $('new-msg').textContent = '';
        $('new-warning').textContent = 'Enregistrement impossible : ' + res.error.message;
        return;
      }
      $('new-msg').textContent = 'Rendez-vous de ' + f.firstname.value.trim() + ' enregistré pour le ' +
        shortDay(f.day.value) + ' à ' + f.time.value + '.';
      newForm.reset();
      $('new-warning').textContent = '';
      loadList();
      loadPending();
    });
  });

  // --- Créneaux bloqués ---
  var blockForm = $('block-form');
  blockForm.elements.from.min = iso(new Date());
  blockForm.elements.to.min = iso(new Date());

  function loadBlocks() {
    db.from('blocked_slots').select('*').gte('day', iso(new Date()))
      .order('day').order('time', { nullsFirst: true })
      .then(function (res) {
        var list = $('blocks');
        list.textContent = '';
        if (res.error) return list.appendChild(el('li', 'ad-error', 'Chargement impossible : ' + res.error.message));
        if (!res.data.length) return list.appendChild(el('li', 'ad-muted', 'Aucun créneau bloqué.'));
        res.data.forEach(function (b) {
          var li = el('li');
          var label = el('div', null, longDay(b.day) + ' · ' + (b.time ? hhmm(b.time) : 'journée entière') + ' ');
          if (b.reason) label.appendChild(el('span', null, '— ' + b.reason));
          li.appendChild(label);
          var del = el('button', 'ad-link is-danger', 'Débloquer');
          del.type = 'button';
          del.addEventListener('click', function () {
            db.from('blocked_slots').delete().eq('id', b.id).then(function (r) {
              if (r.error) return alert('Impossible de débloquer : ' + r.error.message);
              li.remove();
              if (!list.children.length) list.appendChild(el('li', 'ad-muted', 'Aucun créneau bloqué.'));
            });
          });
          li.appendChild(del);
          list.appendChild(li);
        });
      });
  }

  blockForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = blockForm.elements;
    var from = f.from.value;
    var to = f.to.value || from;
    if (to < from) {
      $('block-msg').textContent = 'La date de fin est avant la date de début.';
      return;
    }
    var days = [];
    for (var d = from; d <= to && days.length < 92; d = addDays(d, 1)) days.push(d);
    var btn = blockForm.querySelector('button');
    btn.disabled = true;
    db.from('blocked_slots').insert(days.map(function (day) {
      return { day: day, time: f.time.value || null, reason: f.reason.value.trim() || null };
    })).then(function (res) {
      btn.disabled = false;
      if (res.error) {
        $('block-msg').textContent = 'Impossible de bloquer : ' + res.error.message;
        return;
      }
      $('block-msg').textContent = days.length > 1 ? days.length + ' jours bloqués.' : 'Créneau bloqué.';
      blockForm.reset();
      loadBlocks();
    });
  });
})();
