// Story 0022. Login persistence across browser closure and backend restart is optional.
describe('story 0022: restrict gallery changes to authorized admins', () => {
  it.todo('starts with admin and JHGK&*^(G876BC as the configured credentials');
  it.todo('refuses to start and reports a configuration error when the username is unset');
  it.todo('refuses to start and reports a configuration error when the password is unset');
  it.todo('refuses to start and reports a configuration error when the username is whitespace-only');
  it.todo('refuses to start and reports a configuration error when the username is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)');
  it.todo('shows the gallery sign-in page to an unauthenticated visitor to GET /admin');
  it.todo('takes the visitor to /admin and shows the admin page after sign-in with admin and JHGK&*^(G876BC');
  it.todo('shows a sign-in error and retry prompt for not-the-admin with JHGK&*^(G876BC');
  it.todo('shows the same sign-in error and retry prompt for admin with the-wr0ng-password');
  it.todo('returns HTTP 401 for POST /admin/instructions without a valid login and leaves the instruction queue unchanged');
  it.todo('returns HTTP 401 for POST /admin/show-photo without a valid login and leaves the instruction queue unchanged');
  it.todo('returns HTTP 401 for PATCH /api/photos/:filename without a valid login and leaves the photo selection unchanged');

  describe('verification', () => {
    // Relies on startup presence and whitespace validation.
    it.todo('refuses to start and reports a configuration error when the username is empty');
    it.todo('refuses to start and reports a configuration error when the password is empty');
    it.todo('refuses to start and reports a configuration error when the password is whitespace-only');

    // Relies on startup length validation.
    it.todo('refuses to start and reports a configuration error when the password is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)');
    it.todo('starts with 1234567890ABCDEFGHIJ0987654321AB (32 characters) as the username and the dummy password');
    it.todo('starts with the dummy username and 1234567890ABCDEFGHIJ0987654321AB (32 characters) as the password');

    // Relies on exact username and password matching and the sign-in error.
    it.todo('shows the same sign-in error and retry prompt when the submitted username is blank');
    it.todo('shows the same sign-in error and retry prompt when the submitted password is blank');
    it.todo('shows the same sign-in error and retry prompt when the submitted username is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)');
    it.todo('shows the same sign-in error and retry prompt when the submitted password is 1234567890ABCDEFGHIJ0987654321ABC (33 characters)');
    it.todo('shows the sign-in error and retry prompt when only the username case differs');
    it.todo('shows the sign-in error and retry prompt when only the password case differs');

    // Relies on exact credential matching and successful sign-in.
    it.todo('accepts a configured username with leading and trailing spaces only when those spaces are submitted exactly');
    it.todo('accepts a configured password with leading and trailing spaces only when those spaces are submitted exactly');

    // Relies on startup length validation, exact matching and successful sign-in.
    it.todo('takes the visitor to /admin when the configured and submitted username is 1234567890ABCDEFGHIJ0987654321AB (32 characters) and the password matches');
    it.todo('takes the visitor to /admin when the username matches and the configured and submitted password is 1234567890ABCDEFGHIJ0987654321AB (32 characters)');

    // Relies on successful sign-in and each corresponding mutation guard, plus the existing gallery actions.
    it.todo('lets a signed-in admin queue an instruction through /admin and adds it to the instruction queue');
    it.todo('lets a signed-in admin request SHOW through /admin and queues the SHOW instruction');
    it.todo('lets a signed-in admin change a photo selection through /admin and updates the selection');

    // Relies on admin-page and mutation guards, plus the existing public read routes.
    it.todo('serves GET /instructions?after=0 without an admin login and returns the queued instructions');
    it.todo('serves a photo from GET /images/:filename without an admin login and returns the photo bytes');
    it.todo('serves GET /list without an admin login and returns the selected photo paths');
    it.todo('serves GET /simulator without an admin login and shows the simulator page');
  });
});
