import { useEffect, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MainTabNavigator } from './MainTabNavigator.js';
import { AssistantLauncher, shouldShowAssistantLauncher } from '../components/assistant/AssistantLauncher.js';
import { configureForegroundNotifications } from '../utils/pushNotifications.js';
import { useAuth } from '../context/AuthContext.js';
import { colors } from '../theme/colors.js';

configureForegroundNotifications();

const Stack = createNativeStackNavigator();

const headerOptions = {
  headerStyle: { backgroundColor: colors.surfaceCard },
  headerTintColor: colors.textStrong,
  headerShadowVisible: false,
};

/**
 * One root stack: the tab shell plus every "flow" screen that's reached by pushing on top of it
 * (hotel -> room -> guest details -> payment -> confirmation, My Trips -> booking details, Profile ->
 * edit profile / notifications), the Auth group, and the Assistant (Booking chat), reachable from any
 * screen that needs a session or the chat respectively.
 *
 * The Assistant is a modal-presentation stack screen rather than a hand-rolled overlay: pushing it keeps
 * whatever screen was underneath fully mounted with its state untouched (search filters, selected hotel,
 * scroll position, in-flight requests), and closing it (the header's close button, the hardware back
 * button, or an iOS swipe-down -- all handled by the navigator for free) simply pops back to exactly that
 * screen. The floating launcher is rendered once here, as a sibling of the Stack.Navigator, and navigates
 * via a direct container ref (see AssistantLauncher.js) since it is not itself a screen component.
 */
export function RootNavigator() {
  const { isAuthenticated } = useAuth();
  const navigationRef = useNavigationContainerRef();
  const [routeName, setRouteName] = useState(undefined);

  const syncRouteName = () => setRouteName(navigationRef.getCurrentRoute()?.name);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (!navigationRef.isReady()) return;
      if (!isAuthenticated) {
        navigationRef.navigate('Auth');
        return;
      }
      const data = response?.notification?.request?.content?.data;
      if (data?.entityType === 'booking' && data?.entityId) {
        navigationRef.navigate('BookingDetails', { bookingId: data.entityId });
      } else {
        navigationRef.navigate('Notifications');
      }
    });
    return () => subscription.remove();
  }, [navigationRef, isAuthenticated]);

  return (
    <NavigationContainer ref={navigationRef} onReady={syncRouteName} onStateChange={syncRouteName}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Main" component={MainTabNavigator} />
        <Stack.Screen name="Auth" getComponent={() => require('./AuthNavigator.js').AuthNavigator} />
        <Stack.Screen name="HotelDetails" getComponent={() => require('../screens/HotelDetailsScreen.js').default} options={{ ...headerOptions, headerShown: true, title: '' }} />
        <Stack.Screen name="RoomSelection" getComponent={() => require('../screens/RoomSelectionScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Select a room' }} />
        <Stack.Screen name="Booking" getComponent={() => require('../screens/BookingScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Guest details' }} />
        <Stack.Screen name="BookingReview" getComponent={() => require('../screens/BookingReviewScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Review booking' }} />
        <Stack.Screen name="Payment" getComponent={() => require('../screens/PaymentScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Payment' }} />
        <Stack.Screen name="BookingConfirmation" getComponent={() => require('../screens/BookingConfirmationScreen.js').default} options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="BookingDetails" getComponent={() => require('../screens/BookingDetailsScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Trip details' }} />
        <Stack.Screen name="EditProfile" getComponent={() => require('../screens/EditProfileScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Edit profile' }} />
        <Stack.Screen name="Notifications" getComponent={() => require('../screens/NotificationsScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Notifications' }} />
        <Stack.Screen name="Offers" getComponent={() => require('../screens/OffersScreen.js').default} options={{ ...headerOptions, headerShown: true, title: 'Offers for you' }} />
        <Stack.Screen name="Assistant" getComponent={() => require('../screens/AssistantScreen.js').default} options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack.Navigator>
      {shouldShowAssistantLauncher(routeName) && <AssistantLauncher routeName={routeName} onPress={() => navigationRef.navigate('Assistant')} />}
    </NavigationContainer>
  );
}
