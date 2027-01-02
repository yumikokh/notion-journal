import 'expo-router/entry';

// iOS can start the app for background work without showing it. No route is
// loaded then, so what has to run anyway is registered here.
import '@/features/auto-summary/background';
