/**
 * The privacy policy of the driver app, Cockpit Driver
 * (docs/feature-requests/driver-app-privacy-page.md). Apple asks for a public
 * address with it. What it says must stay true of the code: the mission window
 * and the 30 days come from @cockpit/shared's driver-tracking.js, the rest is
 * listed in the feature doc.
 */
export const PRIVACY_CONTACT = 'contact@gt-ops.club'
export const COMPANY_ADDRESS = 'GT-Ops SAS, 49 Av. Notre Dame des Anges, 4 Imp. Bel-Air, 06110 Le Cannet, France'

export type PrivacyLanguage = 'en' | 'fr'

export interface PrivacyPolicy {
  title: string
  updated: string
  intro: string
  sections: { title: string; paragraphs?: string[]; points?: string[] }[]
}

export const PRIVACY_POLICY: Record<PrivacyLanguage, PrivacyPolicy> = {
  en: {
    title: 'Cockpit Driver: privacy policy',
    updated: 'Last updated: 29 December 2026',
    intro:
      'Cockpit Driver is the app chauffeurs use to receive and carry out the trips sent to them by the companies that use Cockpit. This page says what the app collects about a driver, why, and for how long.',
    sections: [
      { title: 'Who is responsible', paragraphs: [
          'The company that sends you your trips decides how your data is used: it is responsible for it.',
          'GT-Ops creates and runs Cockpit and Cockpit Driver, and handles the data on behalf of that company. GT-Ops also uses Cockpit for its own trips: for those, GT-Ops is the responsible company.',
          `${COMPANY_ADDRESS}. For any question about your data: ${PRIVACY_CONTACT}.`,
        ] },
      {
        title: 'What the app collects',
        points: [
          'Your name, phone number and email address, registered by dispatch. The email address is used to send you a sign-in code.',
          'Your trips, and the time at which you confirm each step (accepted, on the way, at pickup, passenger on board, dropped off).',
          'Your precise location, during a mission only (see below).',
          'Whether location is turned off on your phone during a mission.',
        ],
      },
      {
        title: 'Your location',
        paragraphs: [
          'The app sends your location when you confirm a step, and about every 2 minutes during a mission, even when the phone is locked or you are using another app.',
          'A mission runs from 2 hours before pickup, once you have accepted the trip, until you confirm the drop-off. A trip never completed stops being tracked 12 hours after pickup. Outside a mission, no location is sent.',
          'Dispatch uses it to follow the trip, help you if you are delayed, and check what happened if there is a dispute.',
          'You can refuse location or turn it off at any time in your phone’s settings. You can still receive trips and confirm steps; dispatch then sees that your location is off.',
        ],
      },
      {
        title: 'Who can see it',
        points: [
          'The dispatch staff of the company that sends you the trip, signed in to Cockpit.',
          'GT-Ops, only to run Cockpit and give support.',
          'The client of the trip sees your name and the progress of the trip, never your location.',
          'GT-Ops’ technical providers, only to run the service: OVH (hosting) and IONOS (email).',
        ],
        paragraphs: [
          'Each company has its own Cockpit, on its own server: no company sees another’s trips, drivers or clients.',
          'We do not sell your data. The app has no advertising and does not track you across other apps or websites.',
          'When you tap a directions button, the address of the trip is passed to the app you choose (Waze, Apple Maps or Google Maps), which has its own privacy policy.',
        ],
      },
      {
        title: 'How long it is kept',
        points: [
          'Location trail of a mission: 30 days.',
          'Steps, with their time and location: as long as the booking they belong to, which the company keeps to meet its legal and accounting obligations.',
          'Your name and contact details: as long as you work with the company, then as long as the law requires.',
          'Sign-in: a code is valid for 5 minutes, and a phone stays signed in for up to 90 days.',
          'Backups: 14 more days.',
        ],
      },
      {
        title: 'On your phone',
        paragraphs: ['The app keeps your sign-in and a copy of your latest trips, to show you what has changed. Signing out erases them. A nameboard you share is also saved temporarily in the app’s storage.'],
      },
      {
        title: 'Passengers’ details',
        paragraphs: [
          'The app shows you what you need for the trip: the passenger’s name, addresses, on-site contact and nameboard. Use them for that trip only, and do not share them for any other purpose.',
        ],
      },
      {
        title: 'Why this is allowed, and your rights',
        paragraphs: [
          'This data is used to carry out the work agreed with you and, for location, because the company has a legitimate interest in organising trips and keeping them on time.',
          `You can ask to see, correct or delete your data, to limit its use, to receive a copy, or object to its use, by asking the company that sends you your trips, or by writing to ${PRIVACY_CONTACT}: we pass your request on to it. You can also complain to the French data protection authority, the CNIL (www.cnil.fr).`,
        ],
      },
    ],
  },
  fr: {
    title: 'Cockpit Driver : politique de confidentialité',
    updated: 'Dernière mise à jour : 29 décembre 2026',
    intro:
      'Cockpit Driver est l’app avec laquelle les chauffeurs reçoivent et réalisent les courses envoyées par les sociétés clientes de Cockpit. Cette page explique ce que l’app collecte sur un chauffeur, pourquoi, et pendant combien de temps.',
    sections: [
      { title: 'Qui est responsable', paragraphs: [
          'La société qui vous envoie vos courses décide de l’usage de vos données : c’est elle qui en est responsable.',
          'GT-Ops crée et fait fonctionner Cockpit et Cockpit Driver, et traite les données pour le compte de cette société. GT-Ops utilise aussi Cockpit pour ses propres courses : pour celles-ci, la société responsable est GT-Ops.',
          `${COMPANY_ADDRESS}. Pour toute question sur vos données : ${PRIVACY_CONTACT}.`,
        ] },
      {
        title: 'Ce que l’app collecte',
        points: [
          'Votre nom, votre téléphone et votre adresse e-mail, enregistrés par le dispatch. L’adresse e-mail sert à vous envoyer un code de connexion.',
          'Vos courses, et l’heure à laquelle vous validez chaque étape (acceptée, en route, sur place, passager à bord, déposé).',
          'Votre position précise, pendant une mission seulement (voir ci-dessous).',
          'Le fait que la localisation soit coupée sur votre téléphone pendant une mission.',
        ],
      },
      {
        title: 'Votre position',
        paragraphs: [
          'L’app envoie votre position quand vous validez une étape, et toutes les 2 minutes environ pendant une mission, même quand le téléphone est verrouillé ou que vous utilisez une autre app.',
          'Une mission va de 2 heures avant la prise en charge, une fois la course acceptée, jusqu’à ce que vous validiez la dépose. Une course jamais terminée n’est plus suivie 12 heures après la prise en charge. En dehors d’une mission, aucune position n’est envoyée.',
          'Le dispatch s’en sert pour suivre la course, vous aider en cas de retard et vérifier ce qui s’est passé en cas de litige.',
          'Vous pouvez refuser ou couper la localisation à tout moment dans les réglages du téléphone. Vous pouvez toujours recevoir des courses et valider les étapes ; le dispatch voit alors que votre localisation est coupée.',
        ],
      },
      {
        title: 'Qui peut les voir',
        points: [
          'Le dispatch de la société qui vous envoie la course, connecté à Cockpit.',
          'GT-Ops, uniquement pour faire fonctionner Cockpit et assurer l’assistance.',
          'Le client de la course voit votre nom et l’avancement de la course, jamais votre position.',
          'Les prestataires techniques de GT-Ops, uniquement pour faire fonctionner le service : OVH (hébergement) et IONOS (e-mail).',
        ],
        paragraphs: [
          'Chaque société a son propre Cockpit, sur son propre serveur : aucune ne voit les courses, les chauffeurs ou les clients d’une autre.',
          'Nous ne vendons pas vos données. L’app ne contient pas de publicité et ne vous suit pas dans d’autres apps ou sites.',
          'Quand vous touchez un bouton d’itinéraire, l’adresse de la course est transmise à l’app que vous choisissez (Waze, Plans ou Google Maps), qui a sa propre politique de confidentialité.',
        ],
      },
      {
        title: 'Combien de temps elles sont gardées',
        points: [
          'Trajet suivi pendant une mission : 30 jours.',
          'Étapes, avec leur heure et leur position : aussi longtemps que la réservation concernée, que la société garde pour respecter ses obligations légales et comptables.',
          'Votre nom et vos coordonnées : tant que vous travaillez avec la société, puis aussi longtemps que la loi l’exige.',
          'Connexion : un code est valable 5 minutes, et un téléphone reste connecté 90 jours au plus.',
          'Sauvegardes : 14 jours de plus.',
        ],
      },
      {
        title: 'Sur votre téléphone',
        paragraphs: ['L’app garde votre connexion et une copie de vos dernières courses, pour vous montrer ce qui a changé. La déconnexion les efface. Une pancarte que vous partagez est aussi enregistrée temporairement dans l’app.'],
      },
      {
        title: 'Les informations des passagers',
        paragraphs: [
          'L’app vous montre ce qu’il faut pour la course : nom du passager, adresses, contact sur place et pancarte. Utilisez-les pour cette course seulement, et ne les partagez pas dans un autre but.',
        ],
      },
      {
        title: 'Ce qui l’autorise, et vos droits',
        paragraphs: [
          'Ces données servent à réaliser le travail convenu avec vous et, pour la position, reposent sur l’intérêt légitime de la société à organiser les courses et à les tenir à l’heure.',
          `Vous pouvez demander à voir, corriger ou supprimer vos données, à en limiter l’usage, à en recevoir une copie, ou vous opposer à leur usage, auprès de la société qui vous envoie vos courses, ou en écrivant à ${PRIVACY_CONTACT} : nous lui transmettrons votre demande. Vous pouvez aussi adresser une réclamation à la CNIL (www.cnil.fr).`,
        ],
      },
    ],
  },
}
