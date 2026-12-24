// main.tsx imports this first: a module's imports run in order, so nothing the app loads can ask the network before the door
// is in place (egressDoor.ts).
import { installEgressDoor } from './egressDoor';
installEgressDoor();
