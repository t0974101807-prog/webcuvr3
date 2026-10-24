import { ROLE_NAMES } from './personnelConfig';

export function getGreetingText(user: any, language: string = 'vi') {
  if (!user) return 'Kính chào Quý khách';

  const role = user.role || '';
  let titleStr = '';

  if (role === 'admin') {
    titleStr = user.title || 'Quản trị viên';
  } else {
    const rawTitle = user.title || (role ? ROLE_NAMES[role] : '') || role || 'Biên tập viên';
    titleStr = String(rawTitle).trim();
  }

  let translatedTitle = titleStr;
  const titleLower = titleStr.toLowerCase();
  if (language === 'vi') {
    if (titleLower === 'admin' || titleLower === 'quản trị viên') translatedTitle = 'Quản trị viên';
    else if (titleLower === 'manager' || titleLower === 'manage' || titleLower === 'quản lý') translatedTitle = 'Quản lý';
    else if (titleLower === 'deputy_director' || titleLower === 'deputy director' || titleLower === 'deputydirector' || titleLower === 'phó giám đốc') translatedTitle = 'Phó giám đốc';
    else if (titleLower === 'director' || titleLower === 'giám đốc') translatedTitle = 'Giám đốc';
    else if (titleLower === 'head_of_department' || titleLower === 'head of department' || titleLower === 'headofdept' || titleLower === 'trưởng phòng') translatedTitle = 'Trưởng phòng';
    else if (titleLower === 'lawyer' || titleLower === 'luật sư') translatedTitle = 'Luật sư';
    else if (titleLower === 'traineelawyer' || titleLower === 'trainee lawyer' || titleLower === 'trainee_lawyer' || titleLower === 'luật sư tập sự') translatedTitle = 'Luật sư Tập sự';
    else if (titleLower === 'legal_associate' || titleLower === 'legal associate' || titleLower === 'trợ lý pháp lý') translatedTitle = 'Trợ lý pháp lý';
    else if (titleLower === 'specialist' || titleLower === 'chuyên viên pháp lý') translatedTitle = 'Chuyên viên pháp lý';
    else if (titleLower === 'accountant' || titleLower === 'kế toán') translatedTitle = 'Kế toán';
    else if (titleLower === 'prosecutor' || titleLower === 'kiểm soát viên' || titleLower === 'kiểm soát chất lượng') translatedTitle = 'Kiểm soát chất lượng';
    else if (titleLower === 'controller' || titleLower === 'kiểm soát viên') translatedTitle = 'Kiểm soát viên';
    else if (titleLower === 'editor' || titleLower === 'biên tập viên') translatedTitle = 'Biên tập viên';
    else if (titleLower === 'intern' || titleLower === 'legal_intern' || titleLower === 'thực tập sinh') translatedTitle = 'Thực tập sinh';
    else if (titleLower === 'user' || titleLower === 'người dùng') translatedTitle = 'Người dùng';
  } else {
    if (titleLower === 'admin' || titleLower === 'quản trị viên') translatedTitle = 'Admin';
    else if (titleLower === 'manager' || titleLower === 'manage' || titleLower === 'quản lý') translatedTitle = 'Manager';
    else if (titleLower === 'deputy_director' || titleLower === 'deputy director' || titleLower === 'deputydirector' || titleLower === 'phó giám đốc') translatedTitle = 'Deputy Director';
    else if (titleLower === 'director' || titleLower === 'giám đốc') translatedTitle = 'Director';
    else if (titleLower === 'head_of_department' || titleLower === 'head of department' || titleLower === 'headofdept' || titleLower === 'trưởng phòng') translatedTitle = 'Head of Department';
    else if (titleLower === 'lawyer' || titleLower === 'luật sư') translatedTitle = 'Lawyer';
    else if (titleLower === 'traineelawyer' || titleLower === 'trainee lawyer' || titleLower === 'trainee_lawyer' || titleLower === 'luật sư tập sự') translatedTitle = 'Trainee Lawyer';
    else if (titleLower === 'legal_associate' || titleLower === 'legal associate' || titleLower === 'trợ lý pháp lý') translatedTitle = 'Legal Associate';
    else if (titleLower === 'specialist' || titleLower === 'chuyên viên pháp lý') translatedTitle = 'Specialist';
    else if (titleLower === 'accountant' || titleLower === 'kế toán') translatedTitle = 'Accountant';
    else if (titleLower === 'prosecutor' || titleLower === 'kiểm soát viên' || titleLower === 'kiểm soát chất lượng') translatedTitle = 'Quality Controller';
    else if (titleLower === 'controller' || titleLower === 'kiểm soát viên') translatedTitle = 'Controller';
    else if (titleLower === 'editor' || titleLower === 'biên tập viên') translatedTitle = 'Editor';
    else if (titleLower === 'intern' || titleLower === 'legal_intern' || titleLower === 'thực tập sinh') translatedTitle = 'Intern';
    else if (titleLower === 'user' || titleLower === 'người dùng') translatedTitle = 'User';
  }

  const capitalizedTitle = typeof translatedTitle === 'string' && translatedTitle.length > 0
    ? translatedTitle.charAt(0).toUpperCase() + translatedTitle.slice(1)
    : 'Biên tập viên';

  const userName = (user.name || '').trim();
  const userNameLower = userName.toLowerCase();
  const defaultNames = ['admin', 'administrator', 'system', 'quản trị viên', 'quantrivien', 'root', 'user', 'người dùng', 'nguoidung', 'director', 'giám đốc', 'giamdoc', 'deputy_director', 'phó giám đốc', 'phogiamdoc', 'manager', 'quản lý', 'quanly', 'lawyer', 'luật sư', 'luatsu', 'editor', 'biên tập viên', 'bientapvien'];
  const isDefaultName = defaultNames.includes(userNameLower) || userNameLower === '';

  if (language === 'vi') {
    if (isDefaultName) return `Xin chào, ${capitalizedTitle}`;
    if (userNameLower.startsWith(capitalizedTitle.toLowerCase())) return `Xin chào, ${userName}`;
    return `Xin chào, ${capitalizedTitle} ${userName}`;
  }

  if (isDefaultName) return `Hello, ${capitalizedTitle}`;
  if (userNameLower.startsWith(capitalizedTitle.toLowerCase())) return `Hello, ${userName}`;
  return `Hello, ${capitalizedTitle} ${userName}`;
}