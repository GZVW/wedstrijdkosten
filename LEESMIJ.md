# Wedstrijdkosten GZVW: online zetten

Doe de stappen in deze volgorde. Namen van knoppen in Supabase kunnen iets afwijken.

## 1. Database (Supabase)
1. Open het project van de clubrecords en ga naar **SQL Editor**.
2. Plak de hele inhoud van `database.sql` en klik op **Run**.

Let op: vanaf nu kan alleen een mailadres dat in Beheer > Personen staat een nieuw account krijgen. Dat geldt ook als je zelf in Supabase een account aanmaakt voor de clubrecords. Bestaande accounts blijven gewoon werken.

## 2. Website (GitHub)
1. Maak onder `gzvw` een nieuwe openbare repository met de naam `wedstrijdkosten`.
2. Pak het zipbestand uit en upload alle losse bestanden.
3. Ga naar **Settings > Pages**, kies branch `main` en klik op **Save**.

De site komt op https://gzvw.github.io/wedstrijdkosten/

De code is openbaar, de gegevens niet: die staan in Supabase achter de inlog. Zet dus nooit namen of bedragen in GitHub.

## 3. Mail (Supabase)
Leden krijgen een mail om hun adres te bevestigen. De standaardmail van Supabase gaat niet naar leden, dus koppel een eigen mailbox. Met een Gmail-adres van de club:
1. Zet bij dat Google-account tweestapsverificatie aan en maak een app-wachtwoord op https://myaccount.google.com/apppasswords
2. Ga in Supabase naar **Authentication > Emails > SMTP Settings** en zet **Custom SMTP** aan:
   - Host: `smtp.gmail.com`, poort: `465`
   - Username en afzender: het volledige Gmail-adres
   - Password: het app-wachtwoord

## 4. Inloggen (Supabase, onder Authentication)
1. **Sign In / Providers**: zet **Allow new users to sign up** aan.
2. Zet bij **Email** ook **Confirm email** aan. Dit is noodzakelijk: zonder bevestiging kan iemand een account maken met het adres van een ander. De beheerpagina waarschuwt als het uit staat.
3. **URL Configuration > Redirect URLs**: voeg `https://gzvw.github.io/wedstrijdkosten/` toe.

## 5. Eerste gebruik
1. Open https://gzvw.github.io/wedstrijdkosten/admin.html en log in met je beheerdersaccount van de clubrecords.
2. Voeg personen toe met hun mailadres, en daarna een wedstrijd.
3. Vul bij **Bedragen** de bedragen in en klik op opslaan.
4. Probeer het eerst met een tweede mailadres van jezelf voordat je de link naar leden stuurt.
