# ML Kit makes its registrars by their names, and R8 would remove their constructors. expo-camera
# brings the same rule for the QR scanner; this module does not count on that.
-keep class * implements com.google.firebase.components.ComponentRegistrar { void <init>(); }
