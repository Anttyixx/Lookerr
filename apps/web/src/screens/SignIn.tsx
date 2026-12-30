import { Heading, Sheet } from '../ui/parts.tsx';
import { PlexButton } from './PlexButton.tsx';

export function SignIn({ problem }: { problem?: string | undefined }) {
  return (
    <Sheet>
      <Heading title="Welcome">Sign in with the Plex account you watch with.</Heading>
      <PlexButton problem={problem} />
    </Sheet>
  );
}

export function NoAccess({ name, again }: { name: string; again: () => void }) {
  return (
    <Sheet>
      <Heading title="You don’t have access yet">
        You’re signed in to Plex as <strong>{name}</strong>, but this server hasn’t been shared with that account.
      </Heading>
      <p>
        Ask the server’s owner to share it with you in Plex, then try again. To use another account, sign out of Plex
        first.
      </p>
      <button type="button" className="button" onClick={again}>
        Try again
      </button>
    </Sheet>
  );
}
