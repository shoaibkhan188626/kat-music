# Aurelia release shrinker configuration.

# Preserve useful crash-report source information.
-keepattributes SourceFile,LineNumberTable
-keepattributes Signature,InnerClasses,EnclosingMethod
-keepattributes *Annotation*

# Application-owned native bridge and Android components.
-keep class com.katmusicrn.** { *; }

# React Native bridge entry points.
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
}

# Native method entry points.
-keepclasseswithmembernames,includedescriptorclasses class * {
    native <methods>;
}

# Playback service and vendored audio engine.
-keep class com.doublesymmetry.trackplayer.** { *; }
-keep class com.doublesymmetry.kotlinaudio.** { *; }

# Third-party React Native modules.
-keep class com.horcrux.svg.** { *; }
-keep class com.reactnativedocumentpicker.** { *; }
-keep class com.rnfs.** { *; }
-keep class com.reactnativecommunity.asyncstorage.** { *; }

# Dependency consumer rules remain active.
# Do not suppress all R8 warnings.
