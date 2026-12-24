// Loaded into the app by slow-keyboard.sh: stops the keyboard's program for HOLD_MS when a character
// is about to go into an empty text field.
#import <UIKit/UIKit.h>
#import <objc/runtime.h>
#import <signal.h>

__attribute__((constructor)) static void holdTheKeyboard(void) {
  pid_t keyboard = atoi(getenv("KEYBOARD_PID"));
  int64_t hold = atoll(getenv("HOLD_MS")) * NSEC_PER_MSEC;
  dispatch_async(dispatch_get_main_queue(), ^{
    Class view = NSClassFromString(@"RCTTextInputComponentView");
    SEL selector = NSSelectorFromString(@"textInputShouldChangeText:inRange:");
    Method method = class_getInstanceMethod(view, selector);
    Ivar input = class_getInstanceVariable(view, "_backedTextInputView");
    if (!method || !input) {
      NSLog(@"slow-keyboard: this React Native has another text field, so nothing is held");
      return;
    }
    NSString *(*change)(id, SEL, NSString *, NSRange) = (void *)method_getImplementation(method);
    method_setImplementation(method, imp_implementationWithBlock(^(id self, NSString *text, NSRange range) {
      id<UIKeyInput> field = object_getIvar(self, input);
      if (text.length && !field.hasText) {
        fprintf(stderr, "The keyboard stands still\n");
        kill(keyboard, SIGSTOP);
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, hold), dispatch_get_global_queue(0, 0), ^{
          kill(keyboard, SIGCONT);
        });
      }
      return change(self, selector, text, range);
    }));
  });
}
