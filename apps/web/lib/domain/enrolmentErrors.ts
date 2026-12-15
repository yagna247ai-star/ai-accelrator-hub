/** The "no course yet" error. Its own code lets pages show the course chooser instead of a dead end (docs/REGISTRATION_REDESIGN_SPEC.md AC-6). */
import { AppError } from '@/lib/server/errors';

export const NOT_ENROLLED_MESSAGE = 'You are not enrolled in a journey in this institution.';
export const notEnrolled = () => new AppError(403, 'NOT_ENROLLED', NOT_ENROLLED_MESSAGE);
