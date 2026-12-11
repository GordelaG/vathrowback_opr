import { createApp } from 'vue';
import '@fontsource/ubuntu-sans/400.css';
import '@fontsource/ubuntu-sans/500.css';
import '@fontsource/ubuntu-sans/600.css';
import '@fontsource/ubuntu-sans/700.css';
import '@fontsource/ubuntu-sans/800.css';
import '@fontsource/ubuntu-sans-mono/400.css';
import '@fontsource/ubuntu-sans-mono/500.css';
import '@fontsource/ubuntu-sans-mono/700.css';
import '@flux-ui/components/style.css';
import './styles/app.css';
import './styles/pdf-import.css';
import { registerAppIcons } from './icons';
import App from './App.vue';

registerAppIcons();

createApp(App).mount('#app');
