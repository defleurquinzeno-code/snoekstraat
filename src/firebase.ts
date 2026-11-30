import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyDlH7PnJ3_Lmp9yU9sSSYtI3LjlTLAA8Wc',
  authDomain: 'snoekstraat-a15ff.firebaseapp.com',
  projectId: 'snoekstraat-a15ff',
  storageBucket: 'snoekstraat-a15ff.firebasestorage.app',
  messagingSenderId: '405891858351',
  appId: '1:405891858351:web:3a6c08080a64cbd427395a',
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const provider = new GoogleAuthProvider()
export const db = initializeFirestore(app, { localCache: persistentLocalCache() })
