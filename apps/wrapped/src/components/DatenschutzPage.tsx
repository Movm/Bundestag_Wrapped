import { motion } from 'motion/react';
import { SEO } from '@/components/seo/SEO';
import { PAGE_META } from '@/components/seo/constants';

export function DatenschutzPage() {
  return (
    <>
      <SEO
        title={PAGE_META.privacy.title}
        description={PAGE_META.privacy.description}
        canonicalUrl="/datenschutz"
      />
    <div className="min-h-screen page-bg flex flex-col items-center justify-center px-6 py-12 pt-20">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-2xl"
      >
        <h1 className="ds-display ds-display--lg mb-8">
          Datenschutzerklärung
        </h1>

        <div className="space-y-6 text-on-muted text-sm leading-relaxed">
          <section>
            <h2 className="text-lg font-semibold text-on mb-2">1. Verantwortlicher</h2>
            <p>
              Verantwortlich für diese Website ist Moritz Wächter.
              Kontaktdaten finden Sie im{' '}
              <a
                href="https://www.moritz-waechter.de/impressum"
                target="_blank"
                rel="noopener noreferrer"
                className="text-on-accent hover:text-on-accent underline"
              >
                Impressum
              </a>.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-on mb-2">2. Datenverarbeitung</h2>
            <p className="mb-3">
              Diese Website verwendet <strong className="text-on">keine Cookies</strong> und
              kein geräteübergreifendes Tracking. Es werden keine personenbezogenen Daten an
              Dritte weitergegeben.
            </p>

            <p className="mb-2">
              <strong className="text-on">Webanalyse mit Umami:</strong>
            </p>
            <p className="mb-3">
              Zur Verbesserung dieser Website nutzen wir Umami, ein datenschutzfreundliches
              Analysetool. Umami wird von uns selbst gehostet. Ihre Daten verlassen unseren
              Server nicht und werden nicht an Dritte übermittelt.
            </p>
            <p className="mb-2">Umami erfasst folgende anonymisierte Informationen:</p>
            <ul className="list-disc list-inside space-y-1 ml-2 mb-3">
              <li>Aufgerufene Seiten (URL) und Seitentitel</li>
              <li>Verweildauer</li>
              <li>Verweisende Website (Referrer)</li>
              <li>Browser- und Betriebssystem-Typ</li>
              <li>Bildschirmauflösung</li>
              <li>Gerätetyp (Desktop/Mobil/Tablet)</li>
              <li>Sprache</li>
              <li>Land (abgeleitet aus der IP-Adresse, die anschließend verworfen wird)</li>
            </ul>
            <p className="mb-3">
              Umami verwendet <strong className="text-on">keine Cookies</strong> und speichert
              keine Informationen auf Ihrem Gerät. Es werden keine individuellen Nutzerprofile
              erstellt und kein Tracking über verschiedene Websites hinweg durchgeführt. Ihre
              IP-Adresse wird zur Länderbestimmung verwendet und danach sofort anonymisiert und
              nicht gespeichert.
            </p>
            <p className="mb-4">
              <strong className="text-on">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. f DSGVO
              (berechtigtes Interesse). Unser berechtigtes Interesse liegt in der Analyse der
              Websitenutzung zur Verbesserung unseres Angebots. Da Umami keine Cookies verwendet
              und keine Daten auf Ihrem Gerät speichert, ist keine Einwilligung nach § 25 TTDSG
              erforderlich.
            </p>

            <p className="mb-2">
              <strong className="text-on">Lokale Speicherung (localStorage):</strong> Um Ihren Fortschritt
              und Ihre Einstellungen zu speichern, nutzt diese Website die localStorage-Funktion
              Ihres Browsers:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2 mb-3">
              <li>
                <strong className="text-on">Fortschritt:</strong> Ihre Quiz-Antworten und der aktuelle
                Abschnitt werden lokal gespeichert (automatische Löschung nach 7 Tagen)
              </li>
              <li>
                <strong className="text-on">Toneinstellungen:</strong> Ihre Präferenz zur Stummschaltung
                der Hintergrundmusik
              </li>
            </ul>
            <p>
              Diese Daten verbleiben ausschließlich auf Ihrem Gerät und werden niemals an einen
              Server übertragen. Sie können sie jederzeit über Ihre Browser-Einstellungen löschen.
              Rechtsgrundlage: § 25 Abs. 2 Nr. 2 TTDSG (technisch notwendige Speicherung).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-on mb-2">3. Optionale Eingaben</h2>
            <p>
              Bei der Erstellung von Sharebildern können Sie optional einen Namen eingeben.
              Dieser wird <strong className="text-on">ausschließlich lokal</strong> in Ihrem Browser zur
              Bildgenerierung verwendet, nicht gespeichert und nicht an Server übertragen.
              Nach Verlassen der Seite ist die Eingabe nicht mehr vorhanden.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-on mb-2">4. Hosting</h2>
            <p>
              Die Website wird als statische Seite gehostet. Der Hosting-Anbieter kann
              in Server-Logfiles automatisch Informationen speichern, die Ihr Browser
              übermittelt (z.B. IP-Adresse, Browsertyp, Zeitpunkt des Zugriffs).
              Diese Daten werden nicht mit anderen Datenquellen zusammengeführt.
            </p>
          </section>

          <section id="mcp">
            <h2 className="text-lg font-semibold text-on mb-2">5. MCP-Server (mcp.bundestag-wrapped.de)</h2>
            <p className="mb-3">
              Unter mcp.bundestag-wrapped.de betreiben wir einen öffentlichen MCP-Server, den
              KI-Assistenten wie Claude oder ChatGPT als Connector einbinden können. Er braucht
              kein Konto und keine Anmeldung und liest ausschließlich öffentliche Daten.
            </p>
            <p className="mb-2">
              <strong className="text-on">Was verarbeitet wird:</strong> nur die Angaben, die der
              Assistent beim Aufruf eines Werkzeugs übermittelt (z.B. Suchbegriff, Name einer
              Abgeordneten, Dokumentnummer, Zeitraum). Den Gesprächsverlauf, Ihre Dateien oder
              Ihr Konto beim KI-Anbieter sieht der Server nicht.
            </p>
            <p className="mb-2">
              <strong className="text-on">Weitergabe:</strong> Um eine Anfrage zu beantworten,
              gehen die Werkzeug-Angaben an:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2 mb-3">
              <li>die DIP-Schnittstelle des Deutschen Bundestages (Dokumente, Vorgänge, Personen)</li>
              <li>die offene Schnittstelle von abgeordnetenwatch.de (Abstimmungen, Nebentätigkeiten)</li>
              <li>
                Mistral AI (Paris, Frankreich), um Suchbegriffe der semantischen Suche in einen
                Vektor umzuwandeln
              </li>
              <li>unseren eigenen Analysedienst für Ton- und Themenanalysen, auf demselben Server</li>
            </ul>
            <p className="mb-3">
              <strong className="text-on">Speicherung:</strong> Antworten werden kurz im
              Arbeitsspeicher zwischengespeichert (5 Minuten bis 24 Stunden) und gehen mit jedem
              Neustart verloren. Die Protokolle des MCP-Servers enthalten Endpunkt, Trefferzahl und
              Antwortzeit, aber weder Suchbegriffe noch IP-Adressen. Der Server läuft bei der
              netcup GmbH in Deutschland.
            </p>
            <p>
              Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse am Betrieb
              eines frei zugänglichen Recherchewerkzeugs). Wie Ihr KI-Anbieter mit Ihren Eingaben
              umgeht, regelt dessen eigene Datenschutzerklärung.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-on mb-2">6. Externe Links</h2>
            <p>
              Diese Website enthält Links zu externen Websites (GitHub, Bundestag).
              Für deren Inhalte und Datenschutzpraktiken sind die jeweiligen Betreiber verantwortlich.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-on mb-2">7. Ihre Rechte</h2>
            <p className="mb-3">
              Sie haben gegenüber uns folgende Rechte hinsichtlich Ihrer personenbezogenen Daten:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2 mb-3">
              <li>Recht auf Auskunft (Art. 15 DSGVO)</li>
              <li>Recht auf Berichtigung (Art. 16 DSGVO)</li>
              <li>Recht auf Löschung (Art. 17 DSGVO)</li>
              <li>Recht auf Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
              <li>Recht auf Datenübertragbarkeit (Art. 20 DSGVO)</li>
              <li>
                <strong className="text-on">Widerspruchsrecht (Art. 21 DSGVO):</strong> Sie haben das Recht,
                aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit gegen die
                Verarbeitung Sie betreffender Daten, die auf Art. 6 Abs. 1 lit. f DSGVO beruht,
                Widerspruch einzulegen.
              </li>
            </ul>
            <p className="mb-3">
              Da wir durch Umami keine individuell zuordenbaren Daten speichern (IP-Adressen werden
              sofort anonymisiert), ist eine Identifikation und damit Auskunft, Löschung oder
              Berichtigung in der Praxis nicht möglich.
            </p>
            <p>
              Sie haben zudem das Recht, sich bei einer Datenschutz-Aufsichtsbehörde über die
              Verarbeitung Ihrer personenbezogenen Daten zu beschweren.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-on mb-2">8. Lizenzen</h2>
            <p>
              Informationen zu verwendeten Musik- und Soundlizenzen finden Sie auf der{' '}
              <a
                href="/dokumentation"
                className="text-on-accent hover:text-on-accent underline"
              >
                Dokumentationsseite
              </a>.
            </p>
          </section>
        </div>

        <p className="text-on-muted text-xs mt-10">
          Stand: aktuelle Edition
        </p>
      </motion.div>
    </div>
    </>
  );
}
