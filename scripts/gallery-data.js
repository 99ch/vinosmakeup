'use strict';

// Photos de la galerie. Une ligne par photo : le fichier, la catégorie, le titre.
// Catégories : makeup, mariee, visage, formation, cils, sourcils, ongles, epilation, maquillage, corps.
// Tant que la liste est vide, la page affiche des emplacements « Photo à ajouter ».
//
// Exemple :
//   { src: 'images/galerie/cils-01.webp', cat: 'cils', title: 'Extensions de cils' },
window.VM_GALLERY = [
  { src: 'images/galerie/maquillage-01.webp', cat: 'makeup', title: 'Gèle doré et parure' },
  { src: 'images/galerie/maquillage-02.webp', cat: 'makeup', title: 'Glamour rouge' },
  { src: 'images/galerie/maquillage-03.webp', cat: 'makeup', title: 'Gèle or, regard intense' },
  { src: 'images/galerie/maquillage-04.webp', cat: 'makeup', title: 'Fard orangé' },
  { src: 'images/galerie/maquillage-05.webp', cat: 'makeup', title: 'Teint sculpté' },
  { src: 'images/galerie/maquillage-06.webp', cat: 'makeup', title: 'Look tribal, cauris' },
  { src: 'images/galerie/maquillage-07.webp', cat: 'makeup', title: 'Mariage traditionnel' },
  { src: 'images/galerie/mariee-01.webp', cat: 'mariee', title: 'Mariée en voile' },
  { src: 'images/galerie/maquillage-08.webp', cat: 'makeup', title: 'Gèle et plumes' },
  { src: 'images/galerie/maquillage-09.webp', cat: 'makeup', title: 'Liner doré' },
  { src: 'images/galerie/visage-01.webp', cat: 'visage', title: 'Soin du visage en cabine' },
  { src: 'images/galerie/maquillage-10.webp', cat: 'makeup', title: 'Nude lumineux' },
  { src: 'images/galerie/maquillage-11.webp', cat: 'makeup', title: 'Paillettes et gèle' },
  { src: 'images/galerie/maquillage-12.webp', cat: 'makeup', title: 'Corail et bouche rouge' },
  { src: 'images/galerie/maquillage-13.webp', cat: 'makeup', title: 'Sourire de mariée' },
  { src: 'images/galerie/formation-01.webp', cat: 'formation', title: 'Remise des diplômes' },
  { src: 'images/galerie/maquillage-14.webp', cat: 'makeup', title: 'Regard couleur' },
  { src: 'images/galerie/maquillage-15.webp', cat: 'makeup', title: 'Gèle métallisé' },
  { src: 'images/galerie/maquillage-16.webp', cat: 'makeup', title: 'Mise en beauté douce' },
  { src: 'images/galerie/mariee-02.webp', cat: 'mariee', title: 'Mariée radieuse' },
  { src: 'images/galerie/maquillage-17.webp', cat: 'makeup', title: 'Soirée glamour' },
  { src: 'images/galerie/maquillage-18.webp', cat: 'makeup', title: 'Bouche noire graphique' },
  { src: 'images/galerie/maquillage-19.webp', cat: 'makeup', title: 'Gèle et chaîne dorée' },
  { src: 'images/galerie/maquillage-20.webp', cat: 'makeup', title: 'Volume et satin' },
  { src: 'images/galerie/visage-02.webp', cat: 'visage', title: 'Soin du visage en cabine' },
  { src: 'images/galerie/maquillage-21.webp', cat: 'makeup', title: 'Liner or et blanc' },
  { src: 'images/galerie/maquillage-22.webp', cat: 'makeup', title: 'Reine de la nuit' },
  { src: 'images/galerie/maquillage-23.webp', cat: 'makeup', title: 'Couleurs vives' },
  { src: 'images/galerie/maquillage-24.webp', cat: 'makeup', title: 'Gèle vert et corail' },
  { src: 'images/galerie/formation-02.webp', cat: 'formation', title: 'Nouvelle promotion' },
  { src: 'images/galerie/maquillage-25.webp', cat: 'makeup', title: 'Mariage traditionnel' },
  { src: 'images/galerie/maquillage-26.webp', cat: 'makeup', title: 'Naturel rayonnant' },
  { src: 'images/galerie/maquillage-27.webp', cat: 'makeup', title: 'Gèle doré et perles' },
  { src: 'images/galerie/mariee-03.webp', cat: 'mariee', title: 'Le grand jour' },
  { src: 'images/galerie/maquillage-28.webp', cat: 'makeup', title: 'Shooting lumière' },
  { src: 'images/galerie/maquillage-29.webp', cat: 'makeup', title: 'Regard fumé' },
  { src: 'images/galerie/maquillage-30.webp', cat: 'makeup', title: 'Or et jaune' },
  { src: 'images/galerie/maquillage-31.webp', cat: 'makeup', title: 'Chignon et sourire' },
  { src: 'images/galerie/maquillage-32.webp', cat: 'makeup', title: 'Gèle orange' }
];
