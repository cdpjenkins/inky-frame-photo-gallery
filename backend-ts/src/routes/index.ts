import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { TogglePhotoSelectionCommand } from '../commands/TogglePhotoSelectionCommand';
import { PhotoMetadataRepository } from '../repositories/PhotoMetadataRepository';
import { InstructionRepository } from '../repositories/InstructionRepository';
import { AddInstructionCommand, InvalidInstructionError } from '../commands/AddInstructionCommand';
import { MALFORMED_SHOW_MESSAGE, showInstructionFor } from '../instructions/showInstruction';
import { MALFORMED_SLIDESHOW_MESSAGE, slideshowInstructionFor } from '../instructions/slideshowInstruction';
import { isPhotoFilename } from '../photos/photoFilename';
import { readPhotos } from '../photos/photoFolder';
import { AdminAuthorization } from '../adminAuthorization';
const router = express.Router();
const parseBody = [express.json(), express.urlencoded({ extended: false })];

router.get('/', function(req, res, next) {
  res.render('index', { title: 'Photo Gallery' });
});

router.get('/list', async function(req, res, next) {
  try {
    const imageDir = req.app.get('imageDir');
    const photoMetadataRepository: PhotoMetadataRepository = req.app.get('photoMetadataRepository');

    const { photos } = await readPhotos(imageDir);
    const selectedFiles = photos.filter(file => photoMetadataRepository.getSelection(file));
    const selectedFilesWithPrefix = selectedFiles.map(file => `/images/${file}`);

    res.type('text/plain');
    res.send(selectedFilesWithPrefix.join('\n'));
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    next(error);
  }
});

async function renderAdminPage(req: Request, res: Response, next: NextFunction, error?: string) {
  try {
    const imageDir = req.app.get('imageDir');
    const photoMetadataRepository: PhotoMetadataRepository = req.app.get('photoMetadataRepository');
    const { photos, skippedPhotos } = await readPhotos(imageDir);
    const galleryImages = photos.map(file => ({
      filename: file,
      selected: photoMetadataRepository.getSelection(file),
    }));
    const instructionRepository: InstructionRepository = req.app.get('instructionRepository');
    if (error) {
      res.status(400);
    }
    res.render('admin', {
      title: 'Admin',
      images: galleryImages,
      photosWereSkipped: skippedPhotos.length > 0,
      instructions: instructionRepository.getAll(),
      error,
    });
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    next(error);
  }
}

function hasAdminLogin(req: Request): boolean {
  const authorization: AdminAuthorization | undefined = req.app.get('adminAuthorization');
  return authorization?.hasSession(req.cookies.galleryAdmin) ?? req.app.get('bypassAdminLoginForTests');
}

function renderSignIn(res: Response, status = 200, error?: string) {
  res.status(status).render('sign-in', { title: 'Gallery sign-in', error });
}

// Wrapped so Express sees a 3-argument handler; a 4-argument function is treated as error-handling middleware.
router.get('/admin', (req, res, next) => {
  if (!hasAdminLogin(req)) {
    renderSignIn(res);
    return;
  }
  return renderAdminPage(req, res, next);
});

router.post('/admin/sign-in', express.urlencoded({ extended: false }), (req, res) => {
  const authorization: AdminAuthorization | undefined = req.app.get('adminAuthorization');
  if (!authorization?.matchesCredentials(req.body?.username, req.body?.password)) {
    renderSignIn(res, 401, 'Invalid username or password. Please try again.');
    return;
  }
  res.cookie('galleryAdmin', authorization.startSession(req.cookies.galleryAdmin), {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
  });
  res.redirect('/admin');
});

router.get('/images/:filename', function(req, res, next) {
  const imageDir = req.app.get('imageDir');
  const filename = path.basename(req.params.filename);

  if (!isPhotoFilename(filename)) {
    res.status(404).send('Not found');
    return;
  }

  const filePath = path.resolve(imageDir, filename);
  res.sendFile(filePath, (error: any) => {
    if (error) {
      if (error.code === 'ENOENT' || error.status === 404) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      next(error);
    }
  });
});

router.patch<{ filename: string }>('/api/photos/:filename', requireAdminLogin, ...parseBody, function(req, res, next) {
  try {
    const togglePhotoSelectionCommand: TogglePhotoSelectionCommand = req.app.get('togglePhotoSelectionCommand');
    const filename = path.basename(req.params.filename);
    const { selected } = req.body;
    if (typeof selected !== 'boolean') {
      res.status(400).json({ error: 'selected must be true or false' });
      return;
    }

    togglePhotoSelectionCommand.execute(filename, selected);

    res.json({ selected });
  } catch (error: any) {
    if (error.message === 'Photo not found') {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    next(error);
  }
});

function parseSequenceNumber(value: unknown): number | undefined {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return undefined;
  }
  return Number(value);
}

router.get('/instructions', function(req, res) {
  const instructionRepository: InstructionRepository = req.app.get('instructionRepository');
  const after = parseSequenceNumber(req.query.after);
  if (after === undefined) {
    res.sendStatus(400);
    return;
  }
  if (after > instructionRepository.latestSequenceNumber()) {
    res.sendStatus(409);
    return;
  }
  const instructions = instructionRepository.getAfter(after);

  res.type('text/plain');
  res.send(instructions.map(({ sequenceNumber, text }) => `${sequenceNumber} ${text}`).join('\n'));
});

// Adds an instruction submitted from the admin page: on success, back to the admin page; if the instruction is
// rejected, the admin page is shown again with the reason.
function addInstructionFromAdminPage(req: Request, res: Response, next: NextFunction, text: string) {
  const addInstructionCommand: AddInstructionCommand = req.app.get('addInstructionCommand');

  try {
    addInstructionCommand.execute(text);
  } catch (error) {
    if (error instanceof InvalidInstructionError) {
      renderAdminPage(req, res, next, error.message);
      return;
    }
    next(error);
    return;
  }
  res.redirect('/admin');
}

function requireAdminLogin(req: Request, res: Response, next: NextFunction) {
  if (!hasAdminLogin(req)) {
    res.sendStatus(401);
    return;
  }
  next();
}

function requireAdminFormLogin(req: Request, res: Response, next: NextFunction) {
  if (!hasAdminLogin(req)) {
    renderSignIn(res, 401, 'Please sign in and submit your request again.');
    return;
  }
  next();
}

router.post('/admin/instructions', requireAdminFormLogin, ...parseBody, function(req, res, next) {
  if (typeof req.body.text !== 'string') {
    renderAdminPage(req, res, next, 'Instruction must be text');
    return;
  }
  addInstructionFromAdminPage(req, res, next, req.body.text);
});

router.post('/admin/show-photo', requireAdminFormLogin, ...parseBody, function(req, res, next) {
  if (typeof req.body.filename !== 'string') {
    renderAdminPage(req, res, next, MALFORMED_SHOW_MESSAGE);
    return;
  }
  addInstructionFromAdminPage(req, res, next, showInstructionFor(req.body.filename));
});

router.post('/admin/start-slideshow', requireAdminFormLogin, ...parseBody, function(req, res, next) {
  if (typeof req.body.minutes !== 'string') {
    renderAdminPage(req, res, next, MALFORMED_SLIDESHOW_MESSAGE);
    return;
  }
  addInstructionFromAdminPage(req, res, next, slideshowInstructionFor(req.body.minutes));
});

router.get('/simulator', function(req, res) {
  res.render('simulator', { title: 'Photo Frame Simulator' });
});

export default router;
